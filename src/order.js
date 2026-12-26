// Форма заявки в виде документа 1С: «Записать» — черновик, «Провести» — проверка и кнопки отправки.
// Сайт данные никуда не отправляет: клиент сам отправляет письмо с готовым текстом на российскую почту.
// Telegram/WhatsApp для заявки не используем — при сборе ПД нельзя использовать базы за рубежом (152-ФЗ ст. 18 ч. 5).
// Без отметки согласия (отдельный документ /soglasie/) кнопки «Провести»/«Записать» не срабатывают.
import { CONTACTS } from './content.js';

const DRAFT_KEY = 'order-draft';

function readDraft() {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { return null; }
}
function writeDraft(data) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); return true; } catch { return false; }
}

export function docNumber() {
  const n = String(Math.floor(Date.now() / 1000) % 1000000).padStart(6, '0');
  return `BSL-${n}`;
}

export function initOrder(root, t, lang) {
  const form = root.querySelector('form');
  const msgs = root.querySelector('.messages');
  const done = root.querySelector('.posted');
  const title = root.querySelector('.win-title-text');
  const fields = ['name', 'config', 'kind', 'task', 'contact'];
  const required = ['name', 'task', 'contact'];

  const consent = form.elements.consent;
  const commands = root.querySelectorAll('[data-act="post"], [data-act="write"], [data-act="post-only"]');
  const syncLock = () => commands.forEach((b) => b.classList.toggle('is-locked', !consent.checked));
  consent.addEventListener('change', () => { syncLock(); if (consent.checked) showMessages([]); consent.closest('.consent').classList.remove('invalid'); });

  // согласие не отмечено — объясняем, что нужно, и ведём к галочке
  function consentGiven() {
    if (consent.checked) return true;
    consent.closest('.consent').classList.add('invalid');
    showMessages([t.consentRequired]);
    consent.focus();
    return false;
  }

  const draft = readDraft();
  if (draft) fields.forEach((f) => { if (draft[f] && form.elements[f]) form.elements[f].value = draft[f]; });

  // пришли со страницы услуги или продукта (/?kind=TableAmp) — вид работ уже выбран
  const kind = new URLSearchParams(location.search).get('kind');
  if (kind && [...form.elements.kind.options].some((o) => o.value === kind)) form.elements.kind.value = kind;

  const collect = () => Object.fromEntries(fields.map((f) => [f, form.elements[f].value.trim()]));

  function showMessages(list) {
    msgs.hidden = list.length === 0;
    msgs.querySelector('ul').innerHTML = list.map((m) => `<li>${m}</li>`).join('');
  }

  function validate() {
    const data = collect();
    const errors = [];
    required.forEach((f) => {
      const wrap = form.elements[f].closest('.field');
      const empty = !data[f];
      wrap.classList.toggle('invalid', empty);
      if (empty) errors.push(`${t.required}: «${wrap.querySelector('label').textContent}»`);
    });
    showMessages(errors);
    if (errors.length) form.elements[required.find((f) => !data[f])].focus();
    return errors.length ? null : data;
  }

  form.addEventListener('input', (e) => {
    const wrap = e.target.closest('.field');
    if (wrap && e.target.value.trim()) wrap.classList.remove('invalid');
  });

  root.querySelector('[data-act="write"]').addEventListener('click', () => {
    if (!consentGiven()) return;
    const ok = writeDraft(collect());
    showMessages([]);
    flash(root.querySelector('[data-act="write"]'), ok ? t.saved : t.saveFailed);
  });

  // «Новая заявка»: после проведения документ можно создать заново, без перезагрузки страницы
  const titleNew = title.textContent;
  root.querySelector('[data-act="new"]').addEventListener('click', () => {
    form.reset();
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* приватный режим */ }
    root.dataset.number = docNumber();
    form.elements[0].value = root.dataset.number;
    root.classList.remove('is-posted');
    title.textContent = titleNew;
    done.hidden = true;
    syncLock();
    form.elements.name.focus();
  });

  const post = async () => {
    if (!consentGiven()) return;
    const data = validate();
    if (!data) return;
    writeDraft(data);
    const number = root.dataset.number;
    const text = leadText(data, t, number);
    root.classList.add('is-posted');
    document.dispatchEvent(new CustomEvent('order:posted')); // склад отвечает: табло «проведена» и вспышка света
    title.textContent = `${t.doc} ${number} — ${t.posted}`;
    done.hidden = false;
    done.querySelector('pre').textContent = text;
    const links = sendLinks(text, `${t.doc} ${number}`);
    done.querySelector('[data-send="mail"]').href = links.mail;
    done.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  root.querySelector('[data-act="post"]').addEventListener('click', post);
  root.querySelector('[data-act="post-only"]').addEventListener('click', post);
  form.addEventListener('submit', (e) => { e.preventDefault(); post(); });
  syncLock();
}

function leadText(d, t, number) {
  return [
    `${t.doc} ${number}`,
    `${t.fields.name}: ${d.name}`,
    `${t.fields.config}: ${d.config}`,
    `${t.fields.kind}: ${d.kind}`,
    `${t.fields.task}: ${d.task}`,
    `${t.fields.contact}: ${d.contact}`,
  ].join('\n');
}

function sendLinks(text, subject) {
  const enc = encodeURIComponent;
  return {
    mail: `mailto:${CONTACTS.email}?subject=${enc(subject)}&body=${enc(text)}`,
  };
}

function flash(btn, text) {
  const old = btn.textContent;
  btn.textContent = text;
  btn.disabled = true;
  setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 1400);
}

export function contactLinks() {
  const links = [];
  if (CONTACTS.telegram) links.push({ href: `https://t.me/${CONTACTS.telegram}`, label: `Telegram @${CONTACTS.telegram}`, value: `@${CONTACTS.telegram}`, icon: 'tg' });
  links.push({ href: CONTACTS.phoneHref, label: CONTACTS.phone, value: CONTACTS.phone, icon: 'phone' });
  links.push({ href: `mailto:${CONTACTS.email}`, label: CONTACTS.email, value: CONTACTS.email, icon: 'mail' });
  links.push({ href: CONTACTS.github, label: 'GitHub', value: CONTACTS.github.replace(/^https:\/\/github\.com\//, ''), icon: 'github' });
  return links;
}
