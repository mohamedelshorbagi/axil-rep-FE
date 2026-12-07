// Mock routes for the notification inbox and the SMS report, in the shapes axil-rep-BE returns. Clearly fake data.
'use strict';
const { createECDH } = require('crypto');

const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
// The backend sends the SMS status as its enum number.
const STATUS = { queued: 0, sent: 1, delivered: 2, failed: 3 };

module.exports = function createNotifications({ HttpError, need, page }) {
  const seed = [
    ['order.accepted', 'Order accepted', 'تم قبول الطلب', 'Order 1005 was accepted and will be prepared.', 'تم قبول الطلب 1005 وسيتم تجهيزه.', 1],
    ['special_discount.decided', 'Special discount decision', 'قرار الخصم الخاص', 'Your special discount request for order 1007 was approved.', 'تمت الموافقة على طلب الخصم الخاص للطلب 1007.', 5],
    ['plan.rejected', 'Plan sent back', 'تمت إعادة الخطة', 'A mock plan was sent back.', 'تمت إعادة خطة تجريبية.', 30],
  ];
  const inboxes = {};
  const inbox = (userId) => (inboxes[userId] ??= seed.map(([eventType, titleEn, titleAr, bodyEn, bodyAr, hours], i) => (
    { id: `n-${userId}-${i}`, userId, eventType, titleEn, titleAr, bodyEn, bodyAr, refType: null, refId: null, readAt: i === 2 ? ago(20) : null, createdAt: ago(hours) })));

  const sms = ['delivered', 'delivered', 'sent', 'failed', 'delivered', 'queued', 'failed', 'sent'].map((status, i) => ({
    id: `sms-${i}`, recipientPhone: `+20000000000${i}`, eventType: i % 3 === 0 ? 'order.accepted' : i % 3 === 1 ? 'order.ontheway' : 'password.setup',
    body: 'Mock message', status: STATUS[status], error: status === 'failed' ? 'Mock provider error' : null, attempts: status === 'failed' ? 3 : 1, createdAt: ago(i * 7),
  }));
  const inRange = (q) => sms.filter((m) => (!q.get('from') || m.createdAt >= q.get('from')) && (!q.get('to') || m.createdAt <= q.get('to')));

  // a throwaway public key made at start-up, so no key is stored in the repository
  const vapid = createECDH('prime256v1');
  vapid.generateKeys();

  /** Returns undefined when the path is not one of these routes. */
  return function handle(method, path, q, c) {
    let m;
    if (path === '/devices/web-push/public-key') { need(c); return { publicKey: vapid.getPublicKey().toString('base64url') }; }
    if (path === '/devices' && (method === 'PUT' || method === 'DELETE')) { need(c); return null; }
    if (path === '/notifications' || path.startsWith('/notifications/')) {
      need(c);
      const mine = inbox(c.id);
      if (path === '/notifications') return mine.filter((n) => q.get('unreadOnly') !== 'true' || !n.readAt).slice(0, Number(q.get('take') || 50));
      if (path === '/notifications/unread-count') return { count: mine.filter((n) => !n.readAt).length };
      if (path === '/notifications/read-all') {
        const unread = mine.filter((n) => !n.readAt);
        unread.forEach((n) => (n.readAt = new Date().toISOString()));
        return { marked: unread.length };
      }
      if ((m = /^\/notifications\/([^/]+)\/read$/.exec(path))) {
        const n = mine.find((x) => x.id === m[1]);
        if (!n) throw new HttpError(404, 'Not found');
        n.readAt ??= new Date().toISOString();
        return null;
      }
    }
    if (path === '/sms/report') {
      need(c, 'sms.view');
      const counts = {};
      for (const x of inRange(q)) {
        const key = `${x.eventType}|${x.status}`;
        counts[key] ??= { eventType: x.eventType, status: x.status, count: 0 };
        counts[key].count++;
      }
      return Object.values(counts);
    }
    if (path === '/sms/messages') {
      need(c, 'sms.view');
      return page(inRange(q).filter((x) => !q.get('status') || x.status === STATUS[q.get('status')]), q);
    }
    if ((m = /^\/sms\/messages\/([^/]+)\/resend$/.exec(path)) && method === 'POST') {
      need(c, 'sms.resend');
      const x = sms.find((s) => s.id === m[1] && s.status === STATUS.failed);
      if (!x) throw new HttpError(404, 'No failed message with this id');
      Object.assign(x, { status: STATUS.sent, error: null, attempts: x.attempts + 1 });
      return x;
    }
    return undefined;
  };
};
