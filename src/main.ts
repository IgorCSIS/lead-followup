/**
 * Lead Follow-up: the page.
 *
 * Open a CSV of leads, read a text and an email for each, copy and send.
 * The file is read by the browser and never uploaded. The only request this
 * page can make is to a Google Sheet the person has connected themselves.
 */

import "./style.css";
import { parseLeads, draftsToCsv } from "./lib/csv";
import { buildDrafts, DEMO_BUSINESS, SMS_CHARACTER_LIMIT, type Business, type Draft, type Lead } from "./lib/drafts";
import { copyText, downloadFile } from "./lib/ui";
import { clearEndpoint, describeEndpoint, fetchLeads, loadEndpoint, normalizeEndpoint, saveEndpoint, SheetError } from "./lib/sheet";

type Kind = "sms" | "email";
interface Edit { sms?: string; subject?: string; body?: string }

const SLOTS = 6;
const SIGN_KEY = "lead-followup.sign";
const FIELD_NAMES: Record<keyof Lead, string> = {
  name: "name", phone: "phone", email: "email", projectType: "project", city: "town",
  timeline: "timeline", details: "details", source: "source", submittedAt: "date",
};

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} not found`);
  return node as T;
};

let leads: Lead[] = [];
let drafts: Draft[] = [];
let business: Business = loadSign();
let current: Lead | null = null;
let kind: Kind = "sms";
let page = 0;
/** What the person changed by hand, kept per lead so a new name or company never wipes it. */
const edits = new Map<Lead, Edit>();

function loadSign(): Business {
  try {
    const saved = JSON.parse(localStorage.getItem(SIGN_KEY) ?? "null") as Partial<Business> | null;
    if (saved && typeof saved === "object") {
      const text = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v : fallback);
      return {
        companyName: text(saved.companyName, DEMO_BUSINESS.companyName),
        ownerName: text(saved.ownerName, DEMO_BUSINESS.ownerName),
        phone: text(saved.phone, DEMO_BUSINESS.phone),
      };
    }
  } catch { /* storage blocked or damaged: start from the sample name */ }
  return { ...DEMO_BUSINESS };
}

/* ------------------------------------------------------------- the desk */

const shown = (): Draft[] => (el<HTMLInputElement>("urgent").checked ? drafts.filter((d) => d.isUrgent) : drafts);
const edited = (d: Draft) => ({ sms: d.sms, subject: d.subject, body: d.body, ...edits.get(d.lead) });

function card(d: Draft): HTMLLIElement {
  const li = document.createElement("li");
  const button = document.createElement("button");
  const name = document.createElement("strong");
  const job = document.createElement("span");
  button.type = "button";
  name.textContent = d.lead.name || d.lead.phone || d.lead.email;
  job.textContent = [d.lead.projectType || "Project", d.lead.city].filter(Boolean).join(", ");
  button.append(name, job);
  if (d.isUrgent) {
    const today = document.createElement("em");
    today.textContent = "Today";
    button.append(today);
  }
  button.setAttribute("aria-pressed", String(d.lead === current));
  button.onclick = () => { current = d.lead; draw(); };
  li.append(button);
  return li;
}

function draw(): void {
  drafts = buildDrafts(leads, business);
  const list = shown();
  if (!list.some((d) => d.lead === current)) { current = list[0]?.lead ?? null; page = 0; }
  const pages = Math.max(1, Math.ceil(list.length / SLOTS));
  page = Math.min(page, pages - 1);
  const visible = list.slice(page * SLOTS, page * SLOTS + SLOTS);
  const focused = document.activeElement?.closest("#rack, #low")?.id;
  const hadFocus = focused ? [...document.querySelectorAll(`#${focused} button`)].indexOf(document.activeElement as Element) : -1;
  el("rack").replaceChildren(...visible.map(card));
  el("low").replaceChildren(...visible.map(card));
  if (focused && hadFocus >= 0) document.querySelectorAll<HTMLButtonElement>(`#${focused} button`)[hadFocus]?.focus();

  el("pager").hidden = pages < 2;
  el("page").textContent = `${page * SLOTS + 1} to ${page * SLOTS + visible.length} of ${list.length}`;
  el<HTMLButtonElement>("prev").disabled = page === 0;
  el<HTMLButtonElement>("next").disabled = page >= pages - 1;
  el<HTMLButtonElement>("export").disabled = drafts.length === 0;
  letter(list.find((d) => d.lead === current));
}

function letter(d: Draft | undefined): void {
  const draft = el<HTMLTextAreaElement>("draft");
  const subject = el<HTMLInputElement>("subject");
  el("stage").classList.toggle("empty", !d);
  for (const k of ["sms", "email"] as const) {
    const tab = el<HTMLButtonElement>(`tab-${k}`);
    tab.setAttribute("aria-selected", String(k === kind));
    tab.tabIndex = k === kind ? 0 : -1;
  }
  el("copy").querySelector("span")!.textContent = kind === "sms" ? "Copy the text" : "Copy the email";
  el<HTMLButtonElement>("copy").disabled = !d;
  draft.disabled = !d;
  subject.hidden = kind === "sms" || !d;
  if (!d) {
    el("to-name").textContent = drafts.length ? "Nobody needs an answer today" : "No leads yet";
    el("to-meta").textContent = drafts.length ? "Untick the box below to see everyone." : "Open a list, or use the sample leads.";
    draft.value = ""; el("count").textContent = ""; el("undo").hidden = true; el("ask").replaceChildren(); el("send").hidden = true;
    return;
  }
  const text = edited(d);
  el("to-name").textContent = d.lead.name || "Name missing";
  const reach = kind === "sms" ? d.lead.phone || "no phone number on the list" : d.lead.email || "no email on the list";
  el("to-meta").textContent = [reach, d.lead.timeline].filter(Boolean).join(", ");
  draft.value = kind === "sms" ? text.sms : text.body;
  draft.scrollTop = 0;
  draft.className = kind;
  subject.value = text.subject;
  asked(d.lead);
  counted(d);
}

/** What the person wrote on the form, so the reply can be checked against it. */
function asked(lead: Lead): void {
  const box = el("ask");
  const said = lead.details.trim();
  box.hidden = kind === "email";
  const title = document.createElement("b"), line = document.createElement("span"), from = document.createElement("small");
  title.textContent = said ? "What they wrote" : "What they asked for";
  line.textContent = said || [lead.projectType || "A project", lead.city].filter(Boolean).join(" in ");
  const day = /^\d{4}-\d\d-\d\dT/.test(lead.submittedAt) ? new Date(lead.submittedAt) : null;
  const when = day && !Number.isNaN(day.getTime()) ? day.toLocaleDateString("en-US", { month: "long", day: "numeric" }) : lead.submittedAt;
  from.textContent = [lead.source, when].filter(Boolean).join(", ");
  box.replaceChildren(title, line, from);
}

/** Hands the reply to the phone's own texting app or the person's own inbox. They still press send. */
function handOff(d: Draft): void {
  const a = el<HTMLAnchorElement>("send"), text = edited(d);
  const phone = d.lead.phone.replace(/[^\d+]/g, ""), mail = d.lead.email.trim();
  a.hidden = kind === "sms" ? phone.length < 7 : !/^[^\s@]+@[^\s@]+$/.test(mail);
  a.textContent = kind === "sms" ? "Open in Messages" : "Open in my email";
  a.href = kind === "sms" ? `sms:${phone}?&body=${encodeURIComponent(text.sms)}` : `mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent(text.subject)}&body=${encodeURIComponent(text.body)}`;
}

function counted(d: Draft): void {
  handOff(d);
  const own = edits.get(d.lead);
  el("undo").hidden = !own || Object.keys(own).length === 0;
  const n = edited(d).sms.length;
  const over = n > SMS_CHARACTER_LIMIT;
  const count = el("count");
  count.hidden = kind === "email";
  count.classList.toggle("over", over);
  count.textContent = over ? `${n} characters. Over ${SMS_CHARACTER_LIMIT}, so it may arrive as two texts.` : `${n} of ${SMS_CHARACTER_LIMIT} characters`;
}

function change(part: keyof Edit, value: string): void {
  const d = drafts.find((x) => x.lead === current);
  if (!d) return;
  const own = { ...edits.get(d.lead) };
  if (value === d[part]) delete own[part]; else own[part] = value;
  if (Object.keys(own).length) edits.set(d.lead, own); else edits.delete(d.lead);
  counted(d);
}

/* ------------------------------------------------------------ the leads */

function say(text: string, bad = false): void {
  el("status").textContent = text;
  el("status").classList.toggle("bad", bad);
}

function take(next: Lead[], where: string, extra: string[] = []): void {
  leads = next; edits.clear(); current = null; page = 0;
  el<HTMLInputElement>("urgent").checked = false;
  draw();
  const today = drafts.filter((d) => d.isUrgent).length;
  say([`${where}: ${next.length === 1 ? "1 lead" : `${next.length} leads`}, ${today ? `${today} to answer today` : "none marked urgent"}.`, ...extra].join(" "));
}

function read(csv: string, where: string): boolean {
  const result = parseLeads(csv);
  if (!result.leads.length) {
    say(`I could not find any leads in ${where}. The first row needs column names, such as name, phone and project.`, true);
    return false;
  }
  const extra: string[] = [];
  const missing = result.missingFields.filter((f) => f !== "source" && f !== "submittedAt").map((f) => FIELD_NAMES[f]);
  if (missing.length) extra.push(`No column for ${missing.join(", ")}.`);
  if (result.skippedRows) extra.push(`${result.skippedRows === 1 ? "1 row" : `${result.skippedRows} rows`} had no name, phone or email and ${result.skippedRows === 1 ? "was" : "were"} left out.`);
  take(result.leads, where, extra);
  return true;
}

async function open(file: File): Promise<void> {
  if (/\.(xlsx?|numbers|pdf)$/i.test(file.name)) { say(`${file.name} is not a CSV. In your spreadsheet, choose Download or Save as, then CSV.`, true); return; }
  if (file.size > 5_000_000) { say(`${file.name} is over 5 MB, which is more than a lead list should be.`, true); return; }
  try { read(await file.text(), file.name); } catch { say(`${file.name} could not be read. Try saving it again.`, true); }
}

async function sample(): Promise<void> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}sample_leads.csv`);
    if (!response.ok) throw new Error(String(response.status));
    read(await response.text(), "Sample leads");
  } catch { say("The sample leads could not be loaded. Check your connection, or open your own list.", true); }
}

/* ------------------------------------------------------------- the sheet */

function sheetState(): void {
  const endpoint = loadEndpoint();
  el("sheet-off").hidden = !endpoint;
  el<HTMLInputElement>("sheet-url").hidden = Boolean(endpoint);
  el("sheet-connect").querySelector("span")!.textContent = endpoint ? "Get new leads" : "Connect it";
  if (endpoint) el("sheet-note").textContent = `Connected to ${describeEndpoint(endpoint)}`;
}

async function pull(endpoint: string, remember: boolean): Promise<void> {
  const button = el<HTMLButtonElement>("sheet-connect");
  const note = el("sheet-note");
  button.disabled = true; note.classList.remove("bad"); note.textContent = "Reading your sheet";
  try {
    const result = await fetchLeads(endpoint);
    if (remember) saveEndpoint(endpoint);
    sheetState();
    if (result.leads.length) { take(result.leads, "Your sheet"); el("desk").scrollIntoView(); } else note.textContent = "Connected. The sheet has no leads in it yet.";
  } catch (error) {
    note.textContent = error instanceof SheetError ? error.message : "The sheet could not be read. Try again in a minute.";
    note.classList.add("bad");
  } finally { button.disabled = false; }
}

/* ---------------------------------------------------------------- wiring */

const file = el<HTMLInputElement>("file");
file.onchange = () => { const f = file.files?.[0]; if (f) void open(f); file.value = ""; };
const desk = el("desk");
desk.addEventListener("dragover", (e) => { e.preventDefault(); desk.classList.add("over"); });
desk.addEventListener("dragleave", (e) => { if (!desk.contains(e.relatedTarget as Node | null)) desk.classList.remove("over"); });
desk.addEventListener("drop", (e) => { e.preventDefault(); desk.classList.remove("over"); const f = e.dataTransfer?.files[0]; if (f) void open(f); });

el("use-sample").onclick = () => void sample();
el("paste-open").onclick = () => {
  const box = el("paste"); box.hidden = !box.hidden;
  el("paste-open").setAttribute("aria-expanded", String(!box.hidden));
  if (!box.hidden) el("paste-box").focus();
};
el("paste").onsubmit = (e) => {
  e.preventDefault();
  const pasted = el<HTMLTextAreaElement>("paste-box").value;
  if (new Blob([pasted]).size > 5_000_000) { say("Your pasted list is over 5 MB, which is more than a lead list should be.", true); return; }
  if (read(pasted, "Your pasted list")) { el("paste").hidden = true; el("paste-open").setAttribute("aria-expanded", "false"); }
};

const tabs: Kind[] = ["sms", "email"];
for (const k of tabs) {
  el(`tab-${k}`).onclick = () => { kind = k; draw(); };
  el(`tab-${k}`).onkeydown = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    kind = k === "sms" ? "email" : "sms"; draw(); el(`tab-${kind}`).focus();
  };
}
el<HTMLTextAreaElement>("draft").oninput = (e) => change(kind === "sms" ? "sms" : "body", (e.target as HTMLTextAreaElement).value);
el<HTMLInputElement>("subject").oninput = (e) => change("subject", (e.target as HTMLInputElement).value);
el("undo").onclick = () => { if (current) edits.delete(current); draw(); };
el("prev").onclick = () => { page -= 1; current = shown()[page * SLOTS]?.lead ?? null; draw(); };
el("next").onclick = () => { page += 1; current = shown()[page * SLOTS]?.lead ?? null; draw(); };
el("urgent").onchange = () => { page = 0; draw(); };

let copied = 0;
el("copy").onclick = async () => {
  const d = drafts.find((x) => x.lead === current);
  if (!d) return;
  const text = edited(d);
  const label = el("copy").querySelector("span")!;
  const ok = await copyText(kind === "sms" ? text.sms : `${text.subject}\n\n${text.body}`);
  label.textContent = ok ? "Copied" : "Copy was blocked";
  clearTimeout(copied);
  copied = window.setTimeout(() => { label.textContent = kind === "sms" ? "Copy the text" : "Copy the email"; }, 1400);
};
el("export").onclick = () => downloadFile("lead-replies.csv", draftsToCsv(drafts.map((d) => ({ ...d, ...edited(d) }))), "text/csv;charset=utf-8");

for (const input of document.querySelectorAll<HTMLInputElement>("[data-business]")) {
  const key = input.dataset["business"] as keyof Business;
  input.value = business[key];
  input.oninput = () => {
    business = { ...business, [key]: input.value.trim() || DEMO_BUSINESS[key] };
    try { localStorage.setItem(SIGN_KEY, JSON.stringify(business)); } catch { /* not remembered, still used */ }
    draw();
  };
}

el("sheet-form").onsubmit = (e) => {
  e.preventDefault();
  const saved = loadEndpoint();
  if (saved) { void pull(saved, false); return; }
  try { void pull(normalizeEndpoint(el<HTMLInputElement>("sheet-url").value), true); } catch (error) {
    el("sheet-note").textContent = error instanceof Error ? error.message : "That address does not look right.";
    el("sheet-note").classList.add("bad");
  }
};
el("sheet-off").onclick = () => {
  clearEndpoint(); el<HTMLInputElement>("sheet-url").value = ""; sheetState();
  el("sheet-note").textContent = "Disconnected. The address is gone from this browser.";
};

// Underline the part of the page you are in.
const links = [...document.querySelectorAll<HTMLAnchorElement>('.top nav a[href^="#"]')];
const eye = new IntersectionObserver((seen) => seen.forEach((e) => links.find((x) => x.hash === `#${e.target.id}`)?.toggleAttribute("aria-current", e.isIntersecting)), { rootMargin: "-45% 0px -50%" });
links.forEach((a) => eye.observe(el(a.hash.slice(1))));

sheetState();
draw();
const connected = loadEndpoint();
if (connected) void pull(connected, false); else void sample();
