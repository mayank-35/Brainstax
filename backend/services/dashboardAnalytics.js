const { check } = require("./pricing");

const stages = [
  "Open",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Won",
  "Lost",
];

function validDate(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

function getDateRange(query = {}) {
  const { from, to } = query;

  if (from !== undefined) {
    check(validDate(from), "Invalid start date");
  }

  if (to !== undefined) {
    check(validDate(to), "Invalid end date");
  }

  check(!from || !to || from <= to, "Invalid date range");

  return {
    from: from || null,
    to: to || null,
  };
}

function filterByDate(records, range) {
  return records.filter((record) => {
    if (!range.from && !range.to) return true;

    const timestamp = new Date(record.createdAt);

    if (!Number.isFinite(timestamp.getTime())) {
      return false;
    }

    const date = timestamp.toISOString().slice(0, 10);

    return (
      (!range.from || date >= range.from) &&
      (!range.to || date <= range.to)
    );
  });
}

function round(value) {
  return Number(value.toFixed(2));
}

function groupRecords(records, field, fallback) {
  const groups = new Map();

  for (const record of records) {
    const name = record[field] || fallback;

    groups.set(name, (groups.get(name) || 0) + 1);
  }

  return Array.from(groups, ([name, value]) => ({
    name,
    value,
  })).sort((a, b) => b.value - a.value);
}

function buildLeadAnalytics(leads, range) {
  const filtered = filterByDate(leads, range);

  const active = filtered.filter(
    (lead) => lead.active !== false
  );

  const inactive = filtered.filter(
    (lead) => lead.active === false
  );

  const won = active.filter(
    (lead) => lead.status === "Won"
  );

  const lost = active.filter(
    (lead) => lead.status === "Lost"
  );

  // Lead pipeline

  const pipeline = stages.map((status) => {
    const records = active.filter(
      (lead) => lead.status === status
    );

    return {
      name: status,
      value: records.length,
      amount: round(
        records.reduce(
          (sum, lead) => sum + Number(lead.value || 0),
          0
        )
      ),
    };
  });

  // Lead sources

  const sources = groupRecords(
    active,
    "source",
    "Unknown"
  );

  // Lead categories

  const categories = groupRecords(
    active,
    "leadType",
    "Sales"
  );

  // Salesperson performance

  const salespersonMap = new Map();

  for (const lead of active) {
    const key = String(lead.salesperson || "unassigned");

    if (!salespersonMap.has(key)) {
      salespersonMap.set(key, {
        id: key,
        name: lead.salespersonName || "Unassigned",
        total: 0,
        won: 0,
        lost: 0,
        ongoing: 0,
        wonValue: 0,
      });
    }

    const person = salespersonMap.get(key);

    person.total += 1;

    if (lead.status === "Won") {
      person.won += 1;
      person.wonValue += Number(lead.value || 0);
    } else if (lead.status === "Lost") {
      person.lost += 1;
    } else {
      person.ongoing += 1;
    }
  }

  const salespersonPerformance = Array.from(
    salespersonMap.values()
  )
    .map((person) => ({
      ...person,
      wonValue: round(person.wonValue),
      conversionRate: person.total
        ? round((person.won / person.total) * 100)
        : 0,
    }))
    .sort(
      (a, b) =>
        b.won - a.won ||
        b.wonValue - a.wonValue
    );

  // Follow-up reminders
  // Current reminders are independent of creation date.

  const now = Date.now();
  const nextWeek = now + 7 * 86400000;

  const reminders = [];

  for (const lead of leads) {
    if (
      lead.active === false ||
      ["Won", "Lost"].includes(lead.status)
    ) {
      continue;
    }

    for (const event of lead.events || []) {
      if (event.completedAt || event.cancelledAt) {
        continue;
      }

      const start = Date.parse(event.start);
      const remindAt = Date.parse(
        event.remindAt || event.start
      );

      if (
        !Number.isFinite(start) ||
        !Number.isFinite(remindAt)
      ) {
        continue;
      }

      reminders.push({
        id: event._id,
        leadId: lead._id,
        leadName: lead.name,
        company: lead.company,
        title: event.title,
        kind: event.kind || "event",
        start: event.start,
        remindAt: event.remindAt || event.start,
        status:
          start < now
            ? "Overdue"
            : remindAt <= now
              ? "Due"
              : "Upcoming",
      });
    }
  }

  reminders.sort(
    (a, b) =>
      Date.parse(a.remindAt) - Date.parse(b.remindAt)
  );

  const due = reminders.filter(
    (item) => item.status === "Due"
  );

  const overdue = reminders.filter(
    (item) => item.status === "Overdue"
  );

  const upcoming = reminders.filter(
    (item) =>
      item.status === "Upcoming" &&
      Date.parse(item.remindAt) <= nextWeek
  );

  return {
    range,

    summary: {
      totalLeads: filtered.length,
      activeLeads: active.length,
      inactiveLeads: inactive.length,
      wonLeads: won.length,
      lostLeads: lost.length,

      ongoingLeads:
        active.length - won.length - lost.length,

      wonValue: round(
        won.reduce(
          (sum, lead) => sum + Number(lead.value || 0),
          0
        )
      ),

      lostValue: round(
        lost.reduce(
          (sum, lead) => sum + Number(lead.value || 0),
          0
        )
      ),

      conversionRate: active.length
        ? round((won.length / active.length) * 100)
        : 0,
    },

    pipeline,
    sources,
    categories,
    salespersonPerformance,

    followUps: {
      due: due.length,
      overdue: overdue.length,
      upcoming: upcoming.length,
      totalPending: reminders.length,
      reminders: reminders.slice(0, 50),
    },
  };
}

module.exports = {
  getDateRange,
  filterByDate,
  groupRecords,
  buildLeadAnalytics,
};