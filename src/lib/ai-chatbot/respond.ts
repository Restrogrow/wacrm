/**
 * Webhook-side AI chatbot: decide, generate, send. Never throws — the
 * webhook awaits it inside `after()` and must not fail on bot errors.
 */

import { supabaseAdmin } from "@/lib/flows/admin-client";
import { engineSendContact, engineSendText } from "@/lib/flows/meta-send";
import { consumeAiQuota } from "@/lib/ai/quota";
import { spendKey } from "@/lib/credits/credits";
import { markConversationRead } from "@/lib/whatsapp/read-receipts";
import { audioMime, mediaIdFromUrl, MAX_VOICE_NOTE_BYTES } from "@/lib/ai/voice-note";
import { decrypt } from "@/lib/whatsapp/encryption";
import { downloadMedia, getMediaUrl } from "@/lib/whatsapp/meta-api";
import { isValidE164 } from "@/lib/whatsapp/phone-utils";
import { resolveConversationByPhone } from "@/lib/whatsapp/resolve-conversation";
import { loadCatalogAwareness, searchProductsForChatbot } from "@/lib/catalog/chatbot-search";
import {
  hasActiveShopifyStore,
  lookupShopifyOrderStatus,
  renderOrderStatusReply,
} from "@/lib/shopify/order-status";
import { sendProductCards } from "./product-cards";
import type { ChatbotSettings } from "./chatbot";
import {
  HISTORY_LIMIT,
  chatbotTimeZone,
  generateChatbotReply,
  normalizeChatbotSettings,
  shouldBotReply,
  toChatHistory,
} from "./chatbot";

/**
 * Wait this long before answering. Customers often send a thought as
 * several quick messages ("hi" / "do you deliver" / "to sector 21?");
 * waiting lets the bot answer them together once, and lets an
 * automation or a teammate who answered meanwhile take precedence.
 */
export const REPLY_DEBOUNCE_MS = 1500;

type LatestMessage = { id: string; sender_type: string } | null;

/**
 * After the debounce, should this webhook still answer? Only if the
 * newest message in the thread is still the customer message we saw
 * before waiting. A newer customer message means its own webhook will
 * answer everything; a newer agent/bot message means someone already did.
 */
export function stillLatest(before: LatestMessage, after: LatestMessage): boolean {
  return !!before && !!after && before.id === after.id && after.sender_type === "customer";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type RecentRow = { sender_type: string; content_type: string | null; media_url: string | null };

/** Largest photo we pass to the model. */
export const MAX_CHATBOT_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Newest customer image/audio since the last agent or bot message
 * (`recent` is newest first). Pure, so it can be tested.
 */
export function pickCustomerMedia(recent: RecentRow[]): { kind: "photo" | "voice message"; mediaId: string } | null {
  for (const r of recent) {
    if (r.sender_type !== "customer") break;
    if (r.content_type !== "image" && r.content_type !== "audio") continue;
    const mediaId = mediaIdFromUrl(r.media_url);
    if (mediaId) return { kind: r.content_type === "image" ? "photo" : "voice message", mediaId };
  }
  return null;
}

async function latestCustomerMedia(
  db: ReturnType<typeof supabaseAdmin>,
  accountId: string,
  recent: RecentRow[],
): Promise<{ kind: "photo" | "voice message"; mimeType: string; data: string } | null> {
  const pick = pickCustomerMedia(recent);
  if (!pick) return null;
  try {
    const { data: config } = await db
      .from("whatsapp_config")
      .select("access_token")
      .eq("account_id", accountId)
      .limit(1)
      .maybeSingle();
    if (!config?.access_token) return null;
    const accessToken = decrypt(config.access_token as string);
    const info = await getMediaUrl({ mediaId: pick.mediaId, accessToken });
    const { buffer, contentType } = await downloadMedia({ downloadUrl: info.url, accessToken });
    const type = (contentType || info.mimeType || "").split(";")[0].trim().toLowerCase();
    if (pick.kind === "photo") {
      if (!/^image\/(jpeg|png|webp)$/.test(type) || buffer.byteLength > MAX_CHATBOT_IMAGE_BYTES) return null;
      return { kind: "photo", mimeType: type, data: buffer.toString("base64") };
    }
    if (buffer.byteLength > MAX_VOICE_NOTE_BYTES) return null;
    return { kind: "voice message", mimeType: audioMime(type), data: buffer.toString("base64") };
  } catch (err) {
    console.warn("[ai-chatbot] could not fetch customer media:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Marks the conversation pending (as every hand-off has always done),
 * then — only if a hand-off contact is configured — either hands the
 * customer the team's contact card, or quietly notifies the team's own
 * number instead, depending on `handoff_mode`. Never throws: a failed
 * notification shouldn't break the customer-facing reply that already
 * went out.
 *
 * When `handoff_disabled`, the bot must keep answering, so the chat is
 * never marked pending (that's what makes shouldBotReply go quiet) and
 * the team is never silently pinged (`notify_team`) — nobody should be
 * pulled in. The customer still gets the configured contact as a card
 * (`share_contact`) so they have a way to reach a human if they want.
 */
async function dispatchHandoff(args: {
  db: ReturnType<typeof supabaseAdmin>;
  settings: ChatbotSettings;
  accountId: string;
  userId: string;
  conversationId: string;
  contactId: string;
  customerName: string | null;
  customerPhone: string | null;
  reason: string;
}): Promise<void> {
  const { db, settings, accountId, userId, conversationId, contactId, customerName, customerPhone, reason } = args;
  if (!settings.handoff_disabled) {
    await db
      .from("conversations")
      .update({ status: "pending", updated_at: new Date().toISOString() })
      .eq("id", conversationId);
  }

  const number = settings.handoff_contact_number.trim();
  if (settings.handoff_mode === "none" || !number || !isValidE164(number)) return;
  if (settings.handoff_disabled && settings.handoff_mode === "notify_team") return;

  try {
    if (settings.handoff_mode === "share_contact") {
      await engineSendContact({
        accountId,
        userId,
        conversationId,
        contactId,
        name: settings.handoff_contact_name || "Our team",
        phone: number,
      });
      return;
    }
    // 'notify_team': the customer never sees `number` — a plain-text
    // heads-up goes TO it instead, best-effort. Same 24-hour window
    // rule as any free-form WhatsApp text applies here: if that number
    // hasn't messaged this business recently, Meta will reject it. That
    // failure is only logged, never surfaced to the customer — this is
    // the accepted trade-off of not using a pre-approved template.
    const { conversationId: teamConversationId, contactId: teamContactId } = await resolveConversationByPhone(
      db,
      accountId,
      number,
      settings.handoff_contact_name || null,
    );
    const who = [customerName, customerPhone].filter(Boolean).join(" · ") || "A customer";
    await engineSendText({
      accountId,
      userId,
      conversationId: teamConversationId,
      contactId: teamContactId,
      text: `${who} needs you on WhatsApp.\nReason: ${reason}\nReply to them from the inbox.`,
    });
  } catch (err) {
    console.error("[ai-chatbot] could not reach handoff contact:", err instanceof Error ? err.message : err);
  }
}

export interface ChatbotInbound {
  accountId: string;
  /** Sender-of-record for outbound sends (WhatsApp config owner). */
  userId: string;
  contactId: string;
  conversationId: string;
  text: string;
  isText: boolean;
  /** Photo, voice note, video or document. */
  isMedia?: boolean;
  flowConsumed: boolean;
}

export async function maybeReplyWithAI(input: ChatbotInbound): Promise<void> {
  try {
    const db = supabaseAdmin();

    const { data: row, error: settingsErr } = await db
      .from("ai_chatbot_settings")
      .select("*")
      .eq("account_id", input.accountId)
      .maybeSingle();
    // Missing table (migration 034 not applied) or no row → bot is off.
    if (settingsErr || !row) return;
    const settings = normalizeChatbotSettings(row);
    // Cheap exits before waiting.
    if (!settings.enabled || input.flowConsumed) return;
    if (!(input.isText && input.text.trim()) && !input.isMedia) return;

    const latest = async (): Promise<LatestMessage> => {
      const { data } = await db
        .from("messages")
        .select("id, sender_type")
        .eq("conversation_id", input.conversationId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return (data as LatestMessage) ?? null;
    };
    const before = await latest();
    await sleep(REPLY_DEBOUNCE_MS);
    if (!stillLatest(before, await latest())) return;

    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    const [{ data: conv }, { data: lastAgent }, { data: lastBot }, { count: botCount }] = await Promise.all([
      db
        .from("conversations")
        .select("status, assigned_agent_id")
        .eq("id", input.conversationId)
        .maybeSingle(),
      // A broadcast/campaign template send is attributed to sender_type
      // "agent" too, but it isn't a human actively in this chat — don't
      // let it trigger the "stay quiet, an agent's handling this"
      // pause. Unlike the pending-status gate above, this one has no
      // time-based auto-resume, so a customer replying to a broadcast
      // and never messaging again was getting stuck in silence forever.
      db
        .from("messages")
        .select("created_at")
        .eq("conversation_id", input.conversationId)
        .eq("sender_type", "agent")
        .neq("content_type", "template")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("messages")
        .select("created_at")
        .eq("conversation_id", input.conversationId)
        .eq("sender_type", "bot")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", input.conversationId)
        .eq("sender_type", "bot")
        .gte("created_at", hourAgo),
    ]);

    const decision = shouldBotReply({
      settings,
      flowConsumed: input.flowConsumed,
      isText: input.isText,
      isMedia: input.isMedia,
      text: input.text,
      conversationStatus: (conv?.status as string | undefined) ?? null,
      assignedAgentId: (conv?.assigned_agent_id as string | null | undefined) ?? null,
      lastAgentMessageAt: (lastAgent?.created_at as string | undefined) ?? null,
      lastBotMessageAt: (lastBot?.created_at as string | undefined) ?? null,
      botMessagesLastHour: botCount ?? 0,
      now: Date.now(),
    });
    if (!decision.reply) return;

    // Getting here with conv.status still "pending" means either
    // handoff_disabled bypassed it, or the 2-hour quiet window elapsed
    // and the bot is resuming (shouldBotReply's documented behaviour:
    // "if nobody picked it up, the bot resumes"). Nothing elsewhere
    // ever clears "pending" off a conversation, so without this, the
    // very reply being sent now becomes the new lastBotMessageAt — and
    // the *next* customer message reads as "just handed off" again,
    // going quiet for another 2 hours, on repeat, forever. Pre-existing
    // bug, not specific to handoff_disabled — fix for every account.
    if (conv?.status === "pending") {
      db.from("conversations")
        .update({ status: "open", updated_at: new Date().toISOString() })
        .eq("id", input.conversationId)
        .then(({ error }) => {
          if (error) console.error("[ai-chatbot] could not clear stale pending status:", error.message);
        });
    }

    // Account-wide daily cap and AI credits. Over either, the bot stays
    // quiet and the message waits in the inbox for the team like any
    // other message — which is why running out pauses the bot rather
    // than losing the customer.
    //
    // Keyed on the customer message being answered: Meta retries this
    // webhook, and a retry must not be charged twice for one reply.
    const quota = await consumeAiQuota(
      input.accountId,
      "chatbot",
      spendKey("chatbot", before?.id)
    );
    if (!quota.allowed) {
      console.warn(
        `[ai-chatbot] not replying for account ${input.accountId}: ${quota.reason ?? "quota"}`
      );
      return;
    }

    // Blue ticks + "typing…" while the reply is generated (best-effort).
    void markConversationRead(db, input.accountId, input.conversationId, { typing: true });

    // Recent thread (includes the messages that just arrived), who the
    // customer is, and what the product catalog (if any) knows about —
    // real collections/categories the model can map "tees" or
    // "Theyyam" onto.
    const [{ data: recent }, { data: contact }, catalog, shopifyConnected] = await Promise.all([
      db
        .from("messages")
        .select("sender_type, content_text, content_type, media_url, created_at")
        .eq("conversation_id", input.conversationId)
        .order("created_at", { ascending: false })
        .limit(HISTORY_LIMIT),
      db.from("contacts").select("name, phone").eq("id", input.contactId).maybeSingle(),
      loadCatalogAwareness(db, input.accountId),
      hasActiveShopifyStore(db, input.accountId),
    ]);
    const history = toChatHistory([...(recent ?? [])].reverse());

    // The newest photo / voice note in the customer's latest burst, so
    // the bot can see or hear it. Failure just means the bot answers
    // without it, as before.
    const media = await latestCustomerMedia(db, input.accountId, (recent ?? []) as RecentRow[]);

    const result = await generateChatbotReply(settings, history, {
      accountId: input.accountId,
      media: media ? { mimeType: media.mimeType, data: media.data } : undefined,
      context: {
        customerName: (contact?.name as string | null | undefined) ?? null,
        timeZone: chatbotTimeZone(),
        attachedMedia: media?.kind ?? null,
        catalog,
        shopifyConnected,
      },
    });
    if (!result.ok) {
      console.error("[ai-chatbot] generate failed:", result.error);
      // This is a normal early `return`, not a thrown exception — it
      // never reached the outer catch's fallback/logging below, so an
      // AI-generation failure (rate limit, malformed response, etc.)
      // silently consumed quota and left the customer with nothing.
      // Found live on a client account: every message failed exactly
      // this way, for days, with zero trace anywhere queryable.
      await reportChatbotFailure(db, input, result.error);
      return;
    }

    // Optional extra pacing on top of however long generation itself
    // took, so the reply doesn't feel instant/robotic. 0 by default —
    // today's as-fast-as-possible behaviour. The "typing…" indicator
    // (above) stays up the whole time.
    if (settings.reply_delay_seconds > 0) {
      await sleep(settings.reply_delay_seconds * 1000);
    }

    const send = (text: string) =>
      engineSendText({
        accountId: input.accountId,
        userId: input.userId,
        conversationId: input.conversationId,
        contactId: input.contactId,
        text,
      });

    if (result.productQuery) {
      const products = await searchProductsForChatbot(db, input.accountId, result.productQuery);
      if (products.length) {
        if (result.reply) await send(result.reply);
        await sendProductCards({
          db,
          accountId: input.accountId,
          userId: input.userId,
          conversationId: input.conversationId,
          contactId: input.contactId,
          products,
        });
      } else {
        // Nothing matched — the AI's intro line assumed photos would
        // follow, so it reads oddly alone. A graceful hand-off instead
        // (or, with hand-off disabled, a number to call — the chat stays
        // open and the bot keeps answering regardless).
        await send(
          settings.handoff_disabled
            ? "Sorry, I couldn't find that in our catalog right now — here's a number if you'd like extra help. 🙏"
            : "Sorry, I couldn't find that in our catalog right now — let me get the team to help you. 🙏",
        );
        await dispatchHandoff({
          db,
          settings,
          accountId: input.accountId,
          userId: input.userId,
          conversationId: input.conversationId,
          contactId: input.contactId,
          customerName: (contact?.name as string | null | undefined) ?? null,
          customerPhone: (contact?.phone as string | null | undefined) ?? null,
          reason: `asked about "${result.productQuery}", nothing matched in the catalog`,
        });
      }
      return;
    }

    // Trusting the model's own "order_number" extraction directly — no
    // regex fallback. A regex pass over the current message or chat
    // history can't tell a genuine continuation ("did you check?" right
    // after asking about order #X) apart from an unrelated new question
    // that merely follows one in the same conversation ("is the shop
    // open today?" minutes after order #X was asked about) — it kept
    // hijacking the latter. The model sees the whole conversation and
    // can actually make that judgment; chatbot.ts's "## Order status"
    // prompt now spells out the exact rule (never reuse an old number
    // once the topic has moved on) instead of leaving it implicit.
    const orderNumberQuery = result.orderNumberQuery;

    if (orderNumberQuery) {
      const lookup = await lookupShopifyOrderStatus(db, input.accountId, orderNumberQuery);
      if (lookup) {
        // Never send the model's own "reply" line here — it's supposed
        // to be a neutral "checking now" acknowledgement (the prompt
        // says not to guess the status), but in practice it sometimes
        // confidently claims a status/detail that then flatly
        // contradicts the real lookup sent right after (seen live:
        // "I see order #41235 for Emporio Armani..." immediately
        // followed by "I couldn't find an order #41235"). The real
        // lookup below is the only answer that's ever actually correct.
        await send(
          renderOrderStatusReply(
            lookup.info,
            lookup.orderNameQueried,
            {
              unfulfilled: settings.order_status_unfulfilled_message,
              shipped: settings.order_status_shipped_message,
              tracking: settings.order_status_tracking_message,
            },
            settings.handoff_mode === "share_contact" ? settings.handoff_contact_number : null,
          ),
        );
        return;
      }
      // Couldn't check at all (a DB failure reading shopify_orders) —
      // that's on us, not the customer, so hand off rather than guess
      // (or, with hand-off disabled, a number to call — the bot keeps
      // answering regardless).
      await send(
        settings.handoff_disabled
          ? "Sorry, I couldn't check that order right now — here's a number if you'd like extra help. 🙏"
          : "Sorry, I couldn't check that order right now — let me get the team to help. 🙏",
      );
      await dispatchHandoff({
        db,
        settings,
        accountId: input.accountId,
        userId: input.userId,
        conversationId: input.conversationId,
        contactId: input.contactId,
        customerName: (contact?.name as string | null | undefined) ?? null,
        customerPhone: (contact?.phone as string | null | undefined) ?? null,
        reason: `asked about order ${orderNumberQuery}, couldn't check it`,
      });
      return;
    }

    if (result.reply) await send(result.reply);
    if (result.handoff) {
      // Only add the handoff line when the reply didn't already say so.
      if (!result.reply) await send(settings.handoff_message);
      await dispatchHandoff({
        db,
        settings,
        accountId: input.accountId,
        userId: input.userId,
        conversationId: input.conversationId,
        contactId: input.contactId,
        customerName: (contact?.name as string | null | undefined) ?? null,
        customerPhone: (contact?.phone as string | null | undefined) ?? null,
        reason: result.handoffReason || "needs help from the team",
      });
    }
  } catch (err) {
    console.error("[ai-chatbot] reply failed:", err);
    const message = err instanceof Error ? err.message : String(err);
    await reportChatbotFailure(supabaseAdmin(), input, message);
  }
}

/**
 * A silent failure here previously meant total silence for the
 * customer with zero trace anywhere queryable — found live on a
 * client account: AI credit was being spent (quota check passed) but
 * nothing was ever generated or sent, for every message, for days,
 * with no server-log access to diagnose it from. A graceful apology
 * beats total silence even when the real cause is unknown, and this
 * runs on BOTH the outer catch (thrown exceptions) and a plain early
 * `return` (e.g. generateChatbotReply itself reporting failure) —
 * the latter never reached the former.
 */
async function reportChatbotFailure(
  db: ReturnType<typeof supabaseAdmin>,
  input: ChatbotInbound,
  errorMessage: string,
): Promise<void> {
  try {
    await engineSendText({
      accountId: input.accountId,
      userId: input.userId,
      conversationId: input.conversationId,
      contactId: input.contactId,
      text: "Sorry, I'm having trouble replying right now — our team will follow up here shortly. 🙏",
    });
    await db
      .from("conversations")
      .update({ status: "pending", updated_at: new Date().toISOString() })
      .eq("id", input.conversationId);
  } catch (fallbackErr) {
    console.error("[ai-chatbot] fallback after failure also failed:", fallbackErr);
  }
  db.from("ai_chatbot_errors")
    .insert({ account_id: input.accountId, conversation_id: input.conversationId, error: errorMessage.slice(0, 2000) })
    .then(({ error }) => {
      if (error) console.error("[ai-chatbot] could not log chatbot error:", error.message);
    });
}
