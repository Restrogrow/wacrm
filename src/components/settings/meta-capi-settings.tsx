'use client';

// Settings → WhatsApp → "Send Purchase to Meta" (Conversions API for
// Business Messaging). A sale marked in Repeat Grow — a "Paid client"
// tag, the "Mark as paid" button in a chat, or a Razorpay payment link
// being paid — is sent back to Meta as a Purchase event carrying the
// ctwa_clid Meta gave us on that customer's first ad-referral message,
// so Ads Manager can credit the Click-to-WhatsApp ad that earned it.

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { Send, Loader2, BadgeIndianRupee } from 'lucide-react';

import { IconChip } from '@/components/icon-chip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

interface PurchaseEventRow {
  id: string;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  source: string;
  amount: number;
  currency: string;
  event_time: string;
  http_status: number | null;
  error: string | null;
  created_at: string;
  contact: { id: string; name: string | null; phone: string | null } | null;
}

export function MetaCapiSettings() {
  const [datasetId, setDatasetId] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testEventCode, setTestEventCode] = useState('');
  const [testing, setTesting] = useState(false);
  const [events, setEvents] = useState<PurchaseEventRow[]>([]);

  const load = useCallback(async () => {
    try {
      const [configRes, eventsRes] = await Promise.all([
        fetch('/api/whatsapp/config/meta-capi'),
        fetch('/api/meta-purchase-events'),
      ]);
      if (configRes.ok) {
        const data = await configRes.json();
        setDatasetId(data.metaDatasetId ?? '');
        setEnabled(Boolean(data.sendPurchasesToMeta));
      }
      if (eventsRes.ok) {
        const data = await eventsRes.json();
        setEvents(data.events ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch('/api/whatsapp/config/meta-capi', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta_dataset_id: datasetId, send_purchases_to_meta: enabled }),
      });
      if (res.ok) toast.success('Saved');
      else {
        const body = await res.json().catch(() => null);
        toast.error(body?.error ?? 'Failed to save');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleTestEvent() {
    setTesting(true);
    try {
      const res = await fetch('/api/whatsapp/config/send-test-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testEventCode ? { test_event_code: testEventCode } : {}),
      });
      const result = await res.json();
      if (result.ok) {
        toast.success('Test event sent — check Events Manager → Test events');
      } else {
        toast.error(result.detail ?? 'Test event failed');
      }
    } finally {
      setTesting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-3 text-base font-bold tracking-tight text-foreground">
          <IconChip icon={BadgeIndianRupee} className="size-10 rounded-2xl" />
          Send Purchase to Meta
        </CardTitle>
        <CardDescription className="text-muted-foreground">
          Credit a sale back to the Click-to-WhatsApp ad that brought the customer, via Meta&apos;s Conversions API
          for Business Messaging. Needs the dataset linked to this WhatsApp Business Account (Events Manager — not
          your website/Pixel dataset).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="meta-dataset-id">Meta dataset ID</Label>
          <Input
            id="meta-dataset-id"
            placeholder="e.g. 4692928230936395"
            value={datasetId}
            onChange={(e) => setDatasetId(e.target.value.trim())}
            disabled={loading}
          />
          <p className="text-xs text-muted-foreground">
            Events Manager → Data sources — the dataset connected to this WABA, not a website/ecommerce Pixel dataset.
          </p>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-border p-3">
          <div>
            <p className="text-sm font-medium text-foreground">Send purchases to Meta</p>
            <p className="text-xs text-muted-foreground">Off by default — nothing sends until this is on.</p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} disabled={loading} />
        </div>
        <Button onClick={handleSave} disabled={saving || loading} className="bg-primary text-primary-foreground hover:bg-primary/90">
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          Save
        </Button>

        <div className="border-t border-border pt-4">
          <Label htmlFor="test-event-code">Test event code (optional)</Label>
          <p className="mb-2 text-xs text-muted-foreground">
            From Events Manager → Test events, to see the test event appear there.
          </p>
          <div className="flex gap-2">
            <Input
              id="test-event-code"
              placeholder="TEST12345"
              value={testEventCode}
              onChange={(e) => setTestEventCode(e.target.value.trim())}
            />
            <Button variant="outline" onClick={handleTestEvent} disabled={testing || loading}>
              {testing ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Send test event
            </Button>
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <p className="mb-2 text-sm font-medium text-foreground">Recent sends</p>
          {events.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nothing sent yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Contact</th>
                    <th className="px-3 py-2 text-left font-medium">Source</th>
                    <th className="px-3 py-2 text-left font-medium">Amount</th>
                    <th className="px-3 py-2 text-left font-medium">Status</th>
                    <th className="px-3 py-2 text-left font-medium">When</th>
                    <th className="px-3 py-2 text-left font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e.id} className="border-t border-border">
                      <td className="px-3 py-2 text-foreground">{e.contact?.name || e.contact?.phone || '—'}</td>
                      <td className="px-3 py-2 text-muted-foreground">{e.source}</td>
                      <td className="px-3 py-2 text-foreground">
                        {e.currency} {e.amount}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={
                            e.status === 'sent'
                              ? 'text-primary'
                              : e.status === 'failed'
                                ? 'text-red-500'
                                : 'text-muted-foreground'
                          }
                        >
                          {e.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {new Date(e.created_at).toLocaleString()}
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-2 text-muted-foreground" title={e.error ?? ''}>
                        {e.http_status ? `HTTP ${e.http_status}` : ''}
                        {e.error ? ` ${e.error}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
