/* ===== Helpers ===== */
class BahinError extends Error {}
const uid = () => Math.random().toString(36).slice(2, 9),
  $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
const peso = (c, sg) =>
  (c < 0 ? "-" : sg && c > 0 ? "+" : "") +
  "₱" +
  (Math.abs(c) / 100).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const toCents = (t) => {
  const s = String(t).replace(/[₱,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s))
    throw new BahinError("Enter a valid amount, like 1299.50");
  const [p, c = ""] = s.split("."),
    v = +p * 100 + +(c + "0").slice(0, 2);
  if (v <= 0) throw new BahinError("Amount must be more than zero");
  return v;
};
const sd = (d) =>
  new Date(d + "T00:00").toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
/* Share `total` centavos by weights so the shares add up EXACTLY (largest remainder, BigInt = no rounding errors). */
function allocate(total, w) {
  const ids = Object.keys(w);
  if (!ids.length || ids.some((i) => !(Number.isFinite(w[i]) && w[i] >= 0)))
    throw new BahinError("Weights must be numbers, zero or more");
  const W = ids.map((i) => BigInt(Math.round(w[i] * 1000))),
    S = W.reduce((a, b) => a + b, 0n);
  if (S <= 0n)
    throw new BahinError(
      "Weights must add up to more than zero (check days present)",
    );
  const T = BigInt(total),
    out = {};
  let used = 0n;
  const rem = ids.map((id, k) => {
    const n = T * W[k];
    out[id] = n / S;
    used += out[id];
    return [id, n % S];
  });
  rem.sort((a, b) => (a[1] < b[1]) - (a[1] > b[1]));
  for (let k = 0n; k < T - used; k++) out[rem[Number(k)][0]]++;
  ids.forEach((i) => (out[i] = Number(out[i])));
  return out;
}

/* ===== Members (encapsulation: private fields + validating setters) ===== */
class Member {
  #n;
  #d;
  constructor(name, role = "Member", days = 30, id = uid()) {
    this.id = id;
    this.name = name;
    this.role = role;
    this.days = days;
  }
  get name() {
    return this.#n;
  }
  set name(v) {
    v = String(v).trim();
    if (!v || v.length > 40)
      throw new BahinError("Name must be 1–40 characters");
    this.#n = v;
  }
  get days() {
    return this.#d;
  }
  set days(v) {
    v = Number(v);
    if (!Number.isInteger(v) || v < 0 || v > 31)
      throw new BahinError("Days present must be 0–31");
    this.#d = v;
  }
  get initials() {
    return this.#n
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }
  toJSON() {
    return { id: this.id, name: this.#n, role: this.role, days: this.#d };
  }
}

/* ===== Split rules: ISplit is the "interface"; each rule overrides split() (polymorphism) ===== */
class ISplit {
  constructor(data = {}) {
    if (new.target === ISplit) throw new Error("ISplit is an interface");
    this.data = data;
  }
  split(total, members) {
    throw new Error("split() not implemented");
  }
  toJSON() {
    return { type: this.constructor.name, data: this.data };
  }
}
class EqualSplit extends ISplit {
  label = "Equal";
  split(t, ms) {
    return allocate(t, Object.fromEntries(ms.map((m) => [m.id, 1])));
  }
}
class DaysPresentSplit extends ISplit {
  label = "Days present";
  split(t, ms) {
    return allocate(t, Object.fromEntries(ms.map((m) => [m.id, m.days])));
  }
}
class UsageSplit extends ISplit {
  label = "Usage";
  split(t, ms) {
    return allocate(
      t,
      Object.fromEntries(ms.map((m) => [m.id, this.data[m.id] ?? 0])),
    );
  }
}
class WeightedSplit extends ISplit {
  label = "Weighted";
  split(t, ms) {
    return allocate(
      t,
      Object.fromEntries(ms.map((m) => [m.id, this.data[m.id] ?? 1])),
    );
  }
}
const STRATS = {
  EqualSplit,
  DaysPresentSplit,
  UsageSplit,
  WeightedSplit,
};

/* ===== Expenses: abstract parent, 5 children, each with its own default rule (inheritance) ===== */
class Expense {
  constructor(o) {
    if (new.target === Expense) throw new Error("Expense is abstract");
    if (!String(o.desc).trim()) throw new BahinError("Add a description");
    if (!o.people.length)
      throw new BahinError("Pick at least one person to split with");
    Object.assign(this, {
      id: o.id || uid(),
      desc: String(o.desc).trim(),
      cents: o.cents,
      payer: o.payer,
      people: o.people,
      date: o.date,
      category: o.category || this.defaultCategory,
    });
    this.strategy = o.strategy || this.defaultStrategy();
  }
  defaultStrategy() {
    throw new Error("abstract");
  }
  shares() {
    return this.strategy.split(this.cents, this.people);
  }
  toJSON() {
    return {
      kind: this.constructor.name,
      id: this.id,
      desc: this.desc,
      cents: this.cents,
      payer: this.payer.id,
      people: this.people.map((m) => m.id),
      strategy: this.strategy,
      date: this.date,
      category: this.category,
    };
  }
}
class ElectricityBill extends Expense {
  static label = "Electricity bill";
  get defaultCategory() {
    return "Electricity";
  }
  defaultStrategy() {
    return new DaysPresentSplit();
  }
}
class WaterBill extends Expense {
  static label = "Water bill";
  get defaultCategory() {
    return "Water";
  }
  defaultStrategy() {
    return new DaysPresentSplit();
  }
}
class InternetBill extends Expense {
  static label = "Internet bill";
  get defaultCategory() {
    return "Internet";
  }
  defaultStrategy() {
    return new EqualSplit();
  }
}
class GroceryExpense extends Expense {
  static label = "Groceries / supplies";
  get defaultCategory() {
    return "Groceries";
  }
  defaultStrategy() {
    return new EqualSplit();
  }
}
class TripExpense extends Expense {
  static label = "Trip expense";
  get defaultCategory() {
    return "Trip";
  }
  defaultStrategy() {
    return new EqualSplit();
  }
}
const KINDS = {
  ElectricityBill,
  WaterBill,
  InternetBill,
  GroceryExpense,
  TripExpense,
};
const ICON = {
  ElectricityBill: "⚡",
  WaterBill: "💧",
  InternetBill: "📶",
  GroceryExpense: "🛒",
  TripExpense: "🧳",
};

/* ===== Ledger and fewest-payments settle-up ===== */
class Ledger {
  expenses = [];
  payments = [];
  fairness(ids) {
    const b = Object.fromEntries(ids.map((i) => [i, 0]));
    for (const e of this.expenses) {
      b[e.payer.id] += e.cents;
      const s = e.shares();
      for (const i in s) b[i] -= s[i];
    }
    return b;
  }
  net(ids) {
    const b = this.fairness(ids);
    for (const p of this.payments) {
      b[p.from] += p.cents;
      b[p.to] -= p.cents;
    }
    return b;
  }
  rawDebts() {
    let n = 0;
    for (const e of this.expenses) {
      const s = e.shares();
      for (const i in s) if (i !== e.payer.id && s[i] > 0) n++;
    }
    return n;
  }
}
class DebtSimplifier {
  simplify(bal) {
    const d = [],
      c = [],
      out = [];
    for (const [id, v] of Object.entries(bal)) {
      if (v < 0) d.push([id, -v]);
      else if (v > 0) c.push([id, v]);
    }
    while (d.length && c.length) {
      d.sort((a, b) => b[1] - a[1]);
      c.sort((a, b) => b[1] - a[1]);
      const x = Math.min(d[0][1], c[0][1]);
      out.push({ from: d[0][0], to: c[0][0], cents: x });
      d[0][1] -= x;
      c[0][1] -= x;
      if (!d[0][1]) d.shift();
      if (!c[0][1]) c.shift();
    }
    return out;
  }
}

/* ===== Notifiers (simulated). Reminder ladder = the channel gets firmer each time ===== */
class INotifier {
  notify(m, msg) {
    throw new Error("abstract");
  }
}
class InAppNotifier extends INotifier {
  tone = "Friendly nudge";
  notify(m, t) {
    return `🔔 In-app nudge to ${m.name}: ${t}`;
  }
}
class EmailNotifier extends INotifier {
  tone = "Firm reminder";
  notify(m, t) {
    return `✉️ Email (simulated) to ${m.name}: ${t}`;
  }
}
class SmsNotifier extends INotifier {
  tone = "Final notice";
  notify(m, t) {
    return `💬 SMS (simulated) to ${m.name}: ${t}`;
  }
}
const LADDER = [new InAppNotifier(), new EmailNotifier(), new SmsNotifier()];

/* ===== Supporting classes ===== */
class SimulatedClock {
  constructor(iso) {
    this.d = iso ? new Date(iso) : new Date();
  }
  day() {
    const p = (n) => String(n).padStart(2, "0");
    return `${this.d.getFullYear()}-${p(this.d.getMonth() + 1)}-${p(this.d.getDate())}`;
  }
  stamp() {
    return this.day() + " " + this.d.toTimeString().slice(0, 5);
  }
  month() {
    return this.d.toLocaleString("en", {
      month: "long",
      year: "numeric",
    });
  }
  monthEnd() {
    return (
      this.d.getDate() ===
      new Date(this.d.getFullYear(), this.d.getMonth() + 1, 0).getDate()
    );
  }
  fastForward() {
    this.d = new Date(this.d.getFullYear(), this.d.getMonth() + 1, 0, 23, 59);
  }
  toJSON() {
    return this.d.toISOString();
  }
}
class ActivityLog {
  items = [];
  add(clock, m) {
    this.items.push({ t: clock.stamp(), m });
  }
  recent(n) {
    return this.items.slice(-n).reverse();
  }
}
class ChoreRotation {
  constructor(
    list = [
      "Water refill",
      "Sweep & mop",
      "Comfort room",
      "Trash & recycling",
      "Dishes",
    ],
    week = 0,
    done = [],
  ) {
    this.list = list;
    this.week = week;
    this.done = new Set(done);
  }
  assign(ms) {
    return this.list.map((c, i) => [c, ms[(i + this.week) % ms.length]]);
  }
  toggle(c) {
    this.done.has(c) ? this.done.delete(c) : this.done.add(c);
  }
  rotate() {
    this.week++;
    this.done.clear();
  }
  toJSON() {
    return { list: this.list, week: this.week, done: [...this.done] };
  }
}

/* ===== House: composition (holds members, ledger, chores, log, clock) ===== */
class House {
  constructor(name) {
    name = String(name).trim();
    if (!name) throw new BahinError("Give your house a name");
    Object.assign(this, {
      name,
      members: [],
      ledger: new Ledger(),
      chores: new ChoreRotation(),
      log: new ActivityLog(),
      clock: new SimulatedClock(),
      reminders: {},
    });
    this.note(`${name} was created`);
  }
  note(m) {
    this.log.add(this.clock, m);
  }
  member(id) {
    const m = this.members.find((x) => x.id === id);
    if (!m) throw new BahinError("Unknown member");
    return m;
  }
  addMember(name, role, days) {
    const m = new Member(name, role, days);
    if (this.members.some((x) => x.name.toLowerCase() === m.name.toLowerCase()))
      throw new BahinError(`${m.name} is already in the house`);
    this.members.push(m);
    this.note(`${m.name} joined`);
    return m;
  }
  addExpense(kind, desc, amt, payer, people, strategy) {
    const e = new KINDS[kind]({
      desc,
      cents: toCents(amt),
      payer,
      people,
      strategy,
      date: this.clock.day(),
    });
    e.shares();
    this.ledger.expenses.push(e);
    this.note(`${payer.name} logged ${e.desc} · ${peso(e.cents)}`);
    return e;
  }
  ids() {
    return this.members.map((m) => m.id);
  }
  net() {
    return this.ledger.net(this.ids());
  }
  settle() {
    return new DebtSimplifier().simplify(this.net());
  }
  paidBy(id) {
    return this.ledger.expenses
      .filter((e) => e.payer.id === id)
      .reduce((s, e) => s + e.cents, 0);
  }
  shareOf(id) {
    return this.ledger.expenses.reduce((s, e) => s + (e.shares()[id] || 0), 0);
  }
  pay(t) {
    if (!t || t.cents <= 0) throw new BahinError("Nothing to pay");
    this.ledger.payments.push({ ...t, method: "GCash" });
    this.note(
      `${this.member(t.from).name} paid ${this.member(t.to).name} ${peso(t.cents)} via GCash`,
    );
    if (this.net()[t.from] >= 0) delete this.reminders[t.from];
  }
  remind(t) {
    const lvl = this.reminders[t.from] || 0,
      n = LADDER[Math.min(lvl, 2)],
      who = this.member(t.from);
    this.reminders[t.from] = lvl + 1;
    this.note(`${n.tone} sent to ${who.name}`);
    return n.notify(
      who,
      `please pay ${this.member(t.to).name} ${peso(t.cents)}.`,
    );
  }
  toJSON() {
    return {
      name: this.name,
      clock: this.clock,
      members: this.members,
      expenses: this.ledger.expenses,
      payments: this.ledger.payments,
      chores: this.chores,
      log: this.log.items,
      reminders: this.reminders,
    };
  }
  static fromJSON(d) {
    const h = new House(d.name);
    h.members = d.members.map((m) => new Member(m.name, m.role, m.days, m.id));
    h.clock = new SimulatedClock(d.clock);
    h.ledger.expenses = d.expenses.map(
      (x) =>
        new KINDS[x.kind]({
          ...x,
          payer: h.member(x.payer),
          people: x.people.map((i) => h.member(i)),
          strategy: new STRATS[x.strategy.type](x.strategy.data),
        }),
    );
    h.ledger.payments = d.payments;
    h.chores = new ChoreRotation(d.chores.list, d.chores.week, d.chores.done);
    h.log.items = d.log;
    h.reminders = d.reminders;
    return h;
  }
}

/* ===== Storage: whole house saved as one JSON document ===== */
class JsonStorage {
  constructor(k) {
    this.k = k;
    this.id =
      localStorage.getItem(k + ".id") ||
      (() => {
        const i = uid() + uid();
        try {
          localStorage.setItem(k + ".id", i);
        } catch (e) {}
        return i;
      })();
  }
  async save(h) {
    const b = JSON.stringify(h);
    try {
      localStorage.setItem(this.k, b);
    } catch (e) {}
    try {
      await fetch("/api/house?id=" + this.id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: b,
      });
    } catch (e) {}
  }
  async load() {
    try {
      const r = await fetch("/api/house?id=" + this.id);
      if (r.ok) {
        const d = await r.json();
        if (d) return House.fromJSON(d);
      }
    } catch (e) {}
    try {
      const r = localStorage.getItem(this.k);
      return r ? House.fromJSON(JSON.parse(r)) : null;
    } catch (e) {
      return null;
    }
  }
  clear() {
    try {
      localStorage.removeItem(this.k);
    } catch (e) {}
    fetch("/api/house?id=" + this.id, { method: "DELETE" }).catch(() => {});
  }
}

function demoHouse() {
  const h = new House("Sunrise Boarding House");
  [
    "Lijin Rubyjane",
    "Ate Bing",
    "Karl Reyes",
    "Jessa Lim",
    "Miko Santos",
  ].forEach((n, i) =>
    h.addMember(n, i ? "Member" : "Admin", n === "Karl Reyes" ? 26 : 30),
  );
  const [L, A, K, J, M] = h.members,
    all = h.members;
  h.addExpense(
    "ElectricityBill",
    "VECO electricity",
    "3000",
    L,
    all,
    new UsageSplit({
      [L.id]: 95,
      [A.id]: 70,
      [K.id]: 60,
      [J.id]: 50,
      [M.id]: 45,
    }),
  );
  h.addExpense("WaterBill", "MCWD water", "680", J, all);
  h.addExpense("InternetBill", "Fiber internet", "1299", M, all);
  h.addExpense("GroceryExpense", "Rice sack", "1150", L, all);
  h.addExpense(
    "GroceryExpense",
    "LPG gas",
    "420",
    K,
    all,
    new WeightedSplit({ [A.id]: 2 }),
  );
  h.addExpense("GroceryExpense", "Market run", "1860", A, all);
  return h;
}

/* ===== Screens: abstract Screen, each tab overrides render() ===== */
class Screen {
  render(a) {
    throw new Error("abstract");
  }
}
class WelcomeScreen extends Screen {
  render(a) {
    return `<div style="padding-top:40px"><p class=eye>WELCOME TO</p><h1 style="font-size:44px">Bahin</h1>
<p class=mut>Fair-share bills and chores for housemates, families and barkadas.</p>
<form class=card data-a=create style="margin-top:28px"><label>House name<input name=name placeholder="e.g. Sunrise Boarding House" required></label>
<label>Members (separate with commas, you first)<textarea name=names rows=3 placeholder="Lijin, Ate Bing, Karl"></textarea></label>
<button class=btn style="margin-top:16px">Create house</button></form>
<button class=btn3 data-a=demo>Try the demo house</button></div>`;
  }
}
class HomeScreen extends Screen {
  render(a) {
    const h = a.house,
      me = h.members[0],
      n = h.net()[me.id],
      t = h.settle(),
      tot = h.ledger.expenses.reduce((s, e) => s + e.cents, 0);
    return `<p class=eye>${h.clock.month().toUpperCase()}</p><div class=top><div><h1>Kumusta, ${esc(me.name.split(" ")[0])}</h1><p class=mut>${esc(h.name)}</p></div>${a.av(me)}</div>
<div class=hero><p class=eye>${n > 0 ? "YOU’RE OWED" : n < 0 ? "YOU OWE" : "ALL SETTLED"}</p><div class=big>${peso(Math.abs(n))}</div>
<p>${t.length ? `${t.length} payment${t.length > 1 ? "s" : ""} clear everything` : "Nobody owes anything"}</p><button class=btn2 data-a=tab data-t=settle>Settle up →</button></div>
<div class=qa><button data-a=add><span>＋</span>Add bill</button><button data-a=tab data-t=settle><span>⇄</span>Settle up</button><button data-a=tab data-t=chores><span>✓</span>Chores</button></div>
${h.clock.monthEnd() && t.length ? `<div class=alert data-a=tab data-t=settle>🔔 <b>Month end:</b> ${t.length} payment${t.length > 1 ? "s" : ""} still pending. Send a gentle reminder.</div>` : ""}
<div class=g2><div class=card><span class=eye>HOUSE BILLS</span><b>${peso(tot)}</b></div><div class=card><span class=eye>YOUR SHARE</span><b>${peso(h.shareOf(me.id))}</b></div></div>
<h2>Recent</h2><div class=card>${h.log
      .recent(4)
      .map(
        (e) =>
          `<div class="row sep"><span class=gr>${esc(e.m)}<small>${e.t}</small></span></div>`,
      )
      .join("")}</div>`;
  }
}
class BillsScreen extends Screen {
  render(a) {
    const h = a.house,
      ex = [...h.ledger.expenses].reverse(),
      tot = ex.reduce((s, e) => s + e.cents, 0);
    return `<h1>Bills</h1><p class=mut>${ex.length} bill${ex.length == 1 ? "" : "s"} · ${peso(tot)}</p>
${ex.length ? ex.map((e) => `<div class="card row"><span class=ic>${ICON[e.constructor.name]}</span><div class=gr><b>${esc(e.desc)}</b><small>${esc(e.payer.name)} paid · ${e.strategy.label} split · ${sd(e.date)}</small></div><b>${peso(e.cents)}</b></div>`).join("") : "<p class=empty>No bills yet. Tap “Add bill” to start.</p>"}
<button class=fab data-a=add>＋ Add bill</button>`;
  }
}
class SettleScreen extends Screen {
  render(a) {
    const h = a.house,
      t = h.settle(),
      n = h.net(),
      nm = (i) => esc(h.member(i).name);
    return `<h1>Settle up</h1><p class=mut>Fewest payments clears everything</p>
<div class=hero><p class=eye>DEBT SIMPLIFICATION</p><div class=big>${h.ledger.rawDebts()} <span class=amb>→ ${t.length}</span></div><p>raw debts become payments. Bahin nets everyone’s balance, then matches the biggest debtor to the biggest creditor.</p></div>
${
  t.length
    ? t
        .map(
          (
            x,
            i,
          ) => `<div class=card><div class=row>${a.av(h.member(x.from))}<div class=gr><b>${nm(x.from)} → ${nm(x.to)}</b><small>GCash transfer</small></div><b>${peso(x.cents)}</b></div>
<div class=acts><button class=btn data-a=pay data-i=${i}>Mark as paid</button><button class=btn3 data-a=remind data-i=${i}>🔔 ${LADDER[Math.min(h.reminders[x.from] || 0, 2)].tone}</button></div></div>`,
        )
        .join("")
    : "<p class=empty>🎉 All settled. Nobody owes anything.</p>"
}
<h2>Net balances</h2>${h.members.map((m) => `<div class="row sep">${a.av(m)}<span class=gr>${esc(m.name)}</span><b class="${n[m.id] < 0 ? "neg" : "pos"}">${peso(n[m.id], 1)}</b></div>`).join("")}
<p class=mut style="margin-top:14px">Payments and reminders are simulated. Bahin never moves real money.</p>`;
  }
}
class ChoresScreen extends Screen {
  render(a) {
    const h = a.house,
      as = h.chores.assign(h.members),
      k = as.filter(([c]) => h.chores.done.has(c)).length;
    return `<h1>Chores</h1><p class=mut>${k}/${as.length} done this week</p>
${as.map(([c, m]) => `<button class="card row chore ${h.chores.done.has(c) ? "done" : ""}" data-a=chore data-c="${esc(c)}"><span class=ck>✓</span><b class=gr>${esc(c)}</b>${a.av(m)}<small>${esc(m.name.split(" ")[0])}</small></button>`).join("")}
<button class=btn3 data-a=rotate>↻ Rotate to next week</button><p class=mut style="margin-top:12px">Chores rotate weekly so the same person doesn’t always get the comfort room.</p>`;
  }
}
class ReportScreen extends Screen {
  render(a) {
    const h = a.house,
      ex = h.ledger.expenses,
      tot = ex.reduce((s, e) => s + e.cents, 0),
      cat = {},
      fr = h.ledger.fairness(h.ids());
    ex.forEach((e) => (cat[e.category] = (cat[e.category] || 0) + e.cents));
    return `<h1>Monthly report</h1><p class=mut>Who paid what, and who’s fair</p>
<div class=hero><p class=eye>${h.clock.month().toUpperCase()}</p><div class=big>${peso(tot)}</div><p>${ex.length} bills · ${Object.keys(cat).length} categories</p></div>
<h2>Where it went</h2>${
      Object.entries(cat)
        .sort((x, y) => y[1] - x[1])
        .map(
          ([k, v]) =>
            `<div class=bar><div class=row><span class=gr>${esc(k)}</span><b>${peso(v)}</b></div><i style="width:${tot ? Math.round((100 * v) / tot) : 0}%"></i></div>`,
        )
        .join("") || "<p class=empty>No bills yet.</p>"
    }
<h2>Fairness scoreboard</h2>${h.members.map((m) => `<div class="row sep">${a.av(m)}<span class=gr>${esc(m.name)}<small>paid ${peso(h.paidBy(m.id))} · fair share ${peso(h.shareOf(m.id))}</small></span><b class="${fr[m.id] < 0 ? "neg" : "pos"}">${peso(fr[m.id], 1)}</b></div>`).join("")}
<p class=mut>Green means they covered more than their fair share.</p>
<h2>History</h2><div class=card>${h.log
      .recent(12)
      .map(
        (e) =>
          `<div class="row sep"><span class=gr>${esc(e.m)}<small>${e.t}</small></span></div>`,
      )
      .join("")}</div>
<button class=btn3 data-a=ff>⏩ Fast-forward to end of month (demo)</button>
<button class=btn3 data-a=reset>${a.confirm ? "Tap again to erase everything" : "Start over"}</button>`;
  }
}
const SCREENS = {
  home: new HomeScreen(),
  bills: new BillsScreen(),
  settle: new SettleScreen(),
  chores: new ChoresScreen(),
  report: new ReportScreen(),
};
const TABS = [
  ["home", "🏠", "Home"],
  ["bills", "🧾", "Bills"],
  ["settle", "⇄", "Settle"],
  ["chores", "✓", "Chores"],
  ["report", "📊", "Report"],
];
const PAL = ["#CFE8DC", "#F7DFB5", "#F5CFC6", "#DDD3F0", "#CFE2F3"];

/* ===== App controller: state, actions, rendering ===== */
class App {
  constructor() {
    this.store = new JsonStorage("bahin.v1");
    this.house = null;
    this.loading = 1;
    this.tab = "home";
    this.sheet = 0;
    this.confirm = 0;
    this.render();
    this.store.load().then((h) => {
      this.house = h;
      this.loading = 0;
      this.render();
    });
  }
  av(m) {
    return `<span class=av style="background:${PAL[Math.max(0, this.house.members.indexOf(m)) % 5]}">${esc(m.initials)}</span>`;
  }
  toast(t) {
    const el = $("#toast");
    el.textContent = t;
    el.classList.add("on");
    clearTimeout(this.tm);
    this.tm = setTimeout(() => el.classList.remove("on"), 2600);
  }
  sheetHtml() {
    const ms = this.house.members;
    return `<div class=ov data-a=close></div><form class=sheet data-a=bill><h2 style="margin-top:0">Add a bill</h2>
<label>Type<select name=kind>${Object.entries(KINDS)
      .map(([k, c]) => `<option value=${k}>${c.label}</option>`)
      .join("")}</select></label>
<label>Description<input name=desc placeholder="e.g. VECO electricity" required></label>
<label>Amount (₱)<input name=amt inputmode=decimal placeholder="0.00" required></label>
<label>Paid by<select name=payer>${ms.map((m) => `<option value=${m.id}>${esc(m.name)}</option>`).join("")}</select></label>
<fieldset><legend>Split among</legend>${ms.map((m) => `<label class=chip><input type=checkbox name=p value=${m.id} checked>${esc(m.name)}</label>`).join("")}</fieldset>
<label>Split rule<select name=rule><option value=default>Default for this bill type</option><option value=EqualSplit>Equal</option><option value=DaysPresentSplit>Days present</option><option value=UsageSplit>Usage</option><option value=WeightedSplit>Weighted</option></select></label>
<div id=w hidden>${ms.map((m) => `<label>${esc(m.name)} (units or weight)<input name=n_${m.id} inputmode=decimal placeholder="blank = default"></label>`).join("")}</div>
<div class=sheet-actions><button class=btn>Add bill</button><button type=button class=btn3 data-a=close>Cancel</button></div></form>`;
  }
  render() {
    document.body.classList.toggle("sheet-open", Boolean(this.sheet));
    const h = this.house;
    $("#app").innerHTML = this.loading
      ? "<p class=empty>Loading…</p>"
      : h
        ? SCREENS[this.tab].render(this) +
          (this.sheet ? this.sheetHtml() : "") +
          `<nav>${TABS.map(([k, i, l]) => `<button class="${k === this.tab ? "on" : ""}" data-a=tab data-t=${k} aria-label="${l}"><span>${i}</span>${l}</button>`).join("")}</nav>`
        : new WelcomeScreen().render(this);
  }
  saveBill(f) {
    const d = new FormData(f),
      h = this.house,
      ppl = d.getAll("p").map((i) => h.member(i)),
      rule = d.get("rule");
    let st;
    if (rule !== "default") {
      const data = {};
      ppl.forEach((m) => {
        const v = String(d.get("n_" + m.id)).trim();
        if (v !== "") data[m.id] = Number(v);
      });
      st = new STRATS[rule](data);
    }
    h.addExpense(
      d.get("kind"),
      d.get("desc"),
      d.get("amt"),
      h.member(d.get("payer")),
      ppl,
      st,
    );
  }
  act(a, d, form) {
    const h = this.house;
    try {
      switch (a) {
        case "tab":
          this.tab = d.t;
          this.confirm = 0;
          window.scrollTo(0, 0);
          break;
        case "add":
          this.sheet = 1;
          break;
        case "close":
          this.sheet = 0;
          break;
        case "demo":
          this.house = demoHouse();
          this.toast("Demo house loaded");
          break;
        case "create": {
          const f = new FormData(form),
            nh = new House(f.get("name")),
            names = String(f.get("names"))
              .split(/[,\n]/)
              .map((s) => s.trim())
              .filter(Boolean);
          if (!names.length)
            throw new BahinError("Add at least one member (you)");
          names.forEach((n, i) => nh.addMember(n, i ? "Member" : "Admin"));
          this.house = nh;
          break;
        }
        case "bill":
          this.saveBill(form);
          this.sheet = 0;
          this.toast("Bill added");
          break;
        case "pay":
          h.pay(h.settle()[+d.i]);
          this.toast("Marked as paid (simulated)");
          break;
        case "remind":
          this.toast(h.remind(h.settle()[+d.i]));
          break;
        case "chore":
          h.chores.toggle(d.c);
          break;
        case "rotate":
          h.chores.rotate();
          h.note("This week’s chore roster was rotated");
          break;
        case "ff":
          h.clock.fastForward();
          h.note("Fast-forwarded to month end — bills are now due");
          this.toast("Jumped to month end");
          break;
        case "reset":
          if (!this.confirm) {
            this.confirm = 1;
            break;
          }
          this.store.clear();
          this.house = null;
          this.confirm = 0;
          break;
      }
    } catch (e) {
      if (e instanceof BahinError) {
        this.toast("⚠ " + e.message);
        return;
      }
      console.error(e);
      this.toast("Something went wrong");
      return;
    }
    if (this.house) this.store.save(this.house);
    this.render();
  }
}
const app = new App();
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (b && b.tagName !== "FORM") app.act(b.dataset.a, b.dataset);
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  app.act(e.target.dataset.a, e.target.dataset, e.target);
});
document.addEventListener("change", (e) => {
  if (e.target.name === "rule") {
    const w = $("#w");
    if (w) w.hidden = !/Usage|Weighted/.test(e.target.value);
  }
});
