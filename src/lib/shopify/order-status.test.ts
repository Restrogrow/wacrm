import { describe, it, expect } from 'vitest';

import { describeOrderStage, formatOrderStatusMessage, normalizeOrderNumberQuery, type OrderStatusInfo } from './order-status';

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

describe('describeOrderStage', () => {
  it('reads cancelled first, regardless of fulfillment status', () => {
    expect(describeOrderStage({ fulfillmentStatus: 'FULFILLED', cancelledAt: '2026-12-02T00:00:00Z' })).toBe('Cancelled');
  });

  it('maps each fulfillment status to plain English', () => {
    expect(describeOrderStage({ fulfillmentStatus: 'FULFILLED', cancelledAt: null })).toBe('Shipped');
    expect(describeOrderStage({ fulfillmentStatus: 'PARTIALLY_FULFILLED', cancelledAt: null })).toBe('Partially shipped');
    expect(describeOrderStage({ fulfillmentStatus: 'IN_PROGRESS', cancelledAt: null })).toBe('Partially shipped');
    expect(describeOrderStage({ fulfillmentStatus: 'ON_HOLD', cancelledAt: null })).toBe('On hold');
    expect(describeOrderStage({ fulfillmentStatus: 'REQUEST_DECLINED', cancelledAt: null })).toBe('Fulfillment request declined');
    expect(describeOrderStage({ fulfillmentStatus: 'UNFULFILLED', cancelledAt: null })).toBe('Confirmed — preparing to ship');
    expect(describeOrderStage({ fulfillmentStatus: null, cancelledAt: null })).toBe('Confirmed — preparing to ship');
  });
});

describe('formatOrderStatusMessage', () => {
  it('asks the customer to double-check when the order was not found', () => {
    expect(formatOrderStatusMessage(null, '#99999')).toBe(
      "I couldn't find an order with number #99999 — could you double-check the number?",
    );
  });

  it('includes the stage and total', () => {
    const msg = formatOrderStatusMessage(baseInfo, '#41227');
    expect(msg).toContain('Order #41227: *Confirmed — preparing to ship*');
    expect(msg).toContain('Total: INR 1299.00');
    expect(msg).not.toContain('Tracking:');
  });

  it('adds tracking details when present', () => {
    const msg = formatOrderStatusMessage(
      { ...baseInfo, fulfillmentStatus: 'FULFILLED', tracking: { number: 'SF123', url: 'https://track.example/SF123', company: 'Shiprocket' } },
      '#41227',
    );
    expect(msg).toContain('Order #41227: *Shipped*');
    expect(msg).toContain('Tracking: Shiprocket SF123');
    expect(msg).toContain('https://track.example/SF123');
  });
});
