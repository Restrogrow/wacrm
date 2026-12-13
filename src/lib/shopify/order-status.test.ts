import { describe, it, expect } from 'vitest';

import {
  classifyOrderStatus,
  normalizeOrderNumberQuery,
  renderOrderStatusReply,
  type OrderStatusInfo,
  type OrderStatusTemplates,
} from './order-status';

describe('normalizeOrderNumberQuery', () => {
  it('keeps digits only, prefixed with #', () => {
    expect(normalizeOrderNumberQuery('41227')).toBe('#41227');
    expect(normalizeOrderNumberQuery('#41227')).toBe('#41227');
    expect(normalizeOrderNumberQuery('order #41227 please')).toBe('#41227');
  });

  it('returns null when there are no digits', () => {
    expect(normalizeOrderNumberQuery('')).toBeNull();
    expect(normalizeOrderNumberQuery('my order')).toBeNull();
  });
});

const baseInfo: OrderStatusInfo = {
  orderName: '#41227',
  createdAt: '2026-12-01T00:00:00Z',
  financialStatus: 'PAID',
  fulfillmentStatus: 'UNFULFILLED',
  cancelledAt: null,
  total: '1299.00',
  currency: 'INR',
  tracking: null,
};

describe('classifyOrderStatus', () => {
  it('reads not_found and cancelled first', () => {
    expect(classifyOrderStatus(null)).toBe('not_found');
    expect(classifyOrderStatus({ ...baseInfo, fulfillmentStatus: 'FULFILLED', cancelledAt: '2026-12-02T00:00:00Z' })).toBe('cancelled');
  });

  it('prefers tracking_available over the raw fulfillment enum', () => {
    expect(
      classifyOrderStatus({ ...baseInfo, fulfillmentStatus: 'PARTIALLY_FULFILLED', tracking: { number: 'SF1', url: null, company: null } }),
    ).toBe('tracking_available');
  });

  it('maps fulfillment statuses without tracking', () => {
    expect(classifyOrderStatus({ ...baseInfo, fulfillmentStatus: 'FULFILLED' })).toBe('shipped_no_tracking');
    expect(classifyOrderStatus({ ...baseInfo, fulfillmentStatus: 'PARTIALLY_FULFILLED' })).toBe('shipped_no_tracking');
    expect(classifyOrderStatus({ ...baseInfo, fulfillmentStatus: 'IN_PROGRESS' })).toBe('shipped_no_tracking');
    expect(classifyOrderStatus({ ...baseInfo, fulfillmentStatus: 'UNFULFILLED' })).toBe('unfulfilled');
    expect(classifyOrderStatus({ ...baseInfo, fulfillmentStatus: 'ON_HOLD' })).toBe('unfulfilled');
    expect(classifyOrderStatus({ ...baseInfo, fulfillmentStatus: null })).toBe('unfulfilled');
  });
});

const templates: OrderStatusTemplates = {
  unfulfilled: "Your order {{order_number}} hasn't been dispatched yet — it should go out within 1-2 days.",
  shipped: 'Your order {{order_number}} has left our side and should reach you within 4-5 days.',
  tracking: 'Order {{order_number}} tracking: {{tracking_number}} ({{tracking_company}}) {{tracking_url}}',
};

const templatesWithCallout: OrderStatusTemplates = {
  unfulfilled: "Your order {{order_number}} hasn't shipped yet. Need help? Call {{contact_number}}.",
  shipped: 'Your order {{order_number}} is on its way. Need help? Call {{contact_number}}.',
  tracking: templates.tracking,
};

describe('renderOrderStatusReply', () => {
  it('asks the customer to double-check when the order was not found', () => {
    expect(renderOrderStatusReply(null, '#99999', templates)).toBe(
      "I couldn't find an order with number #99999 — could you double-check the number?",
    );
  });

  it('reports a cancelled order plainly', () => {
    expect(renderOrderStatusReply({ ...baseInfo, cancelledAt: '2026-12-02T00:00:00Z' }, '#41227', templates)).toBe(
      'Order #41227 was cancelled.',
    );
  });

  it('fills the unfulfilled template with the order number', () => {
    const msg = renderOrderStatusReply(baseInfo, '#41227', templates);
    expect(msg).toBe("Your order #41227 hasn't been dispatched yet — it should go out within 1-2 days.");
  });

  it('fills the shipped template when fulfilled but no tracking yet', () => {
    const msg = renderOrderStatusReply({ ...baseInfo, fulfillmentStatus: 'FULFILLED' }, '#41227', templates);
    expect(msg).toBe('Your order #41227 has left our side and should reach you within 4-5 days.');
  });

  it('fills the tracking template, ignoring unfulfilled/shipped entirely', () => {
    const msg = renderOrderStatusReply(
      { ...baseInfo, fulfillmentStatus: 'FULFILLED', tracking: { number: 'SF123', url: 'https://track.example/SF123', company: 'Shiprocket' } },
      '#41227',
      templates,
    );
    expect(msg).toBe('Order #41227 tracking: SF123 (Shiprocket) https://track.example/SF123');
  });

  it('fills {{contact_number}} in unfulfilled/shipped templates when given', () => {
    expect(renderOrderStatusReply(baseInfo, '#41227', templatesWithCallout, '+919968364820')).toBe(
      "Your order #41227 hasn't shipped yet. Need help? Call +919968364820.",
    );
    expect(
      renderOrderStatusReply({ ...baseInfo, fulfillmentStatus: 'FULFILLED' }, '#41227', templatesWithCallout, '+919968364820'),
    ).toBe('Your order #41227 is on its way. Need help? Call +919968364820.');
  });

  it('leaves {{contact_number}} blank when no number is given', () => {
    expect(renderOrderStatusReply(baseInfo, '#41227', templatesWithCallout)).toBe(
      "Your order #41227 hasn't shipped yet. Need help? Call .",
    );
  });
});
