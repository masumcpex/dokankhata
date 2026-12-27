import { S, L } from '../state.js';
import { mailto, html, icon, legalLinks, LINKS } from '../ui.js';

const QA = () => [
  [L('আমার সব তথ্য কোথায় জমা থাকে?', 'Where is my data stored?'),
   L('সব তথ্য CPEX ক্লাউডের নিরাপদ ডাটাবেসে জমা হয়। ফোন বা কম্পিউটারে নয়। ফোন হারালে বা বদলালে লগইন করলেই সব ফিরে পাবেন। প্রতিটি দোকানের তথ্য আলাদা, অন্য দোকান দেখতে পারে না।', 'Everything is saved in the secure CPEX cloud database, not on your phone or computer. If you lose or change your phone, just sign in and it is all there. Every shop’s data is separate and no other shop can see it.')],
  [L('বাকি কীভাবে লিখব?', 'How do I record credit?'),
   L('"নতুন বুক" চেপে নাম ও মোবাইল নম্বর দিন (ফোরম্যানের নাম ও নম্বর ঐচ্ছিক)। বুক নম্বর নিজে থেকে বসে, সবচেয়ে ছোট খালি নম্বর। এরপর "বাকি" মেনুতে নামের পাশের +2, +5 বাটন চাপুন, বা কাস্টমারের পেজে "বাকি যোগ" দিন। টাকা ফেরত দিলে "জমা" চাপুন।', 'Tap "New book", enter name and mobile (foreman name and number are optional). The book number is assigned automatically: the smallest free number. Then in the Credit menu tap the +2, +5 buttons beside the name, or use "Add credit" on the customer page. When they pay, tap "Pay".')],
  [L('ভুল এন্ট্রি হলে কী করব?', 'I made a wrong entry. What now?'),
   L('নিজের দেওয়া বাকি এন্ট্রি 10 মিনিটের মধ্যে "বাতিল" করা যায়। তার পরে মালিক বা ম্যানেজার কারণ লিখে বাতিল করতে পারবেন। বাতিল হলেও রেকর্ড অডিট লগে থেকে যায়।', 'You can cancel your own credit entry within 10 minutes. After that an owner or manager can cancel it with a reason. Cancelled entries stay in the audit log.')],
  [L('বিল কি মুছে ফেলা যায়?', 'Can a bill be deleted?'),
   L('না। বিল শুধু কারণসহ বাতিল করা যায়। বাতিল করলে স্টক ও কাস্টমারের হিসাব আগের মতো হয়ে যায়। এতে হিসাবে গরমিল হয় না।', 'No. A bill can only be cancelled with a reason. Cancelling restores the stock and the customer’s balance, so the books always stay correct.')],
  [L('কাস্টমার মুছলে কী হয়?', 'What happens when I delete a customer?'),
   L('কাস্টমারের হিসাব শূন্য হলে তাকে মুছতে পারবেন (নিশ্চিত করতে বলবে)। সে তালিকা থেকে সরে যাবে, কিন্তু আগের বিল ও এন্ট্রি অডিট রেকর্ডে থাকবে।', 'You can delete a customer once the balance is zero (you will be asked to confirm). They disappear from the lists but past bills and entries stay in the audit history.')],
  [L('কাস্টমার কীভাবে নিজের হিসাব দেখবে?', 'How can a customer see their own balance?'),
   L('কাস্টমারের পেজে "ব্যক্তিগত লিংক" আছে। লিংক কপি করে WhatsApp-এ পাঠান। সে শুধু দেখতে পারবে, কিছু বদলাতে পারবে না। লিংক ফাঁস হলে "নতুন লিংক" চাপুন।', 'Each customer page has a private link. Copy it and send it on WhatsApp. They can only view, never change anything. If it leaks, create a new link.')],
  [L('কর্মচারী যোগ করব কীভাবে?', 'How do I add staff?'),
   L('"কর্মচারী" মেনুতে তার ইমেইল ও ভূমিকা (ম্যানেজার, কর্মচারী, দর্শক) দিন। সে ওই ইমেইলে লগইন করলেই দোকান দেখতে পাবে। কর্মচারী ক্রয়মূল্য ও লাভ দেখে না।', 'In the Team menu enter their email and role (manager, staff, viewer). When they sign in with that email they see your shop. Staff do not see buying prices or profit.')],
  [L('আমি কয়টি দোকান খুলতে পারি?', 'How many shops can I open?'),
   L('একটি অ্যাকাউন্টে একটি দোকান। দোকান খুলতে অ্যাডমিনের দেওয়া গোপন কোড লাগে, এবং সেটা একবারই।', 'One shop per account. Opening a shop needs the secret code from the admin, and only once.')],
  [L('বারকোড স্ক্যান কবে আসবে?', 'When will barcode scan arrive?'),
   L('এর জন্য ডাটাবেসে কাজ চলছে, খুব শীঘ্রই সবার জন্য চালু হবে।', 'We are working on the database for it. It will be available to everyone very soon.')],
  [L('পাসওয়ার্ড ভুলে গেলে?', 'I forgot my password.'),
   L('লগইন পেজে "পাসওয়ার্ড ভুলে গেছেন?" চাপুন। ইমেইলে নতুন পাসওয়ার্ডের লিংক যাবে।', 'On the sign-in page tap "Forgot password?". A reset link will be emailed to you.')],
];

export async function render(ctx) {
  const { el } = ctx; ctx.title(L('সাহায্য ও প্রশ্নোত্তর', 'Help & FAQ'));
  el.innerHTML = html`<div class="stack" style="max-width:760px"><div class="page-head"><div><h1>${L('সাহায্য ও প্রশ্নোত্তর', 'Help & FAQ')}</h1><div class="sub">${L('সচরাচর জানতে চাওয়া প্রশ্ন', 'Frequently asked questions')}</div></div></div>
    <div class="card pad0 faq">${QA().map(([q, a]) => html`<details><summary><span>${q}</span>${icon('chevron')}</summary><p>${a}</p></details>`)}</div>
    <div class="card stack" style="gap:8px"><b>${L('আরও সাহায্য লাগলে', 'Need more help?')}</b><a href="${LINKS.contact}" target="_blank" rel="noopener" style="color:var(--brand);font-weight:600">${L('যোগাযোগ / সাপোর্টে যান', 'Contact / Support')}</a><span class="muted sm"><a href="${mailto('info@masumcpex.com', 'Help & FAQ')}" style="color:var(--brand)">info@masumcpex.com</a> · <a href="${mailto('contact@masumcpex.com', 'Help & FAQ')}" style="color:var(--brand)">contact@masumcpex.com</a></span>${legalLinks()}</div></div>`.toString();
}
