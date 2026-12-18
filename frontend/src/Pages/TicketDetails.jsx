import RecordLayout from "../components/RecordLayout";
import "../workspace.css";
import { useEffect, useState } from "react";

import {
  Link,
  useParams,
  useOutletContext,
} from "react-router-dom";

import axios from "axios";

import {
  ArrowLeft,
  AlertTriangle,
  Clock,
  CheckCircle2,
  User,
  Building2,
  CalendarDays,
  ClipboardList,
  RotateCcw,
  ShieldAlert,
  FileText,
} from "lucide-react";

import {
  apiRoot,
  auth,
  button,
  input,
  useRecord,
} from "../components/recordApi";

import {
  Shell,
  Tabs,
  Collaboration,
  Popup,
} from "../components/RecordView";

import { TaskList } from "./Tasks";

const api = apiRoot + "/service-tickets";

const statusColors = {
  Open: "bg-blue-100 text-blue-700",
  "In Progress": "bg-yellow-100 text-yellow-700",
  Resolved: "bg-green-100 text-green-700",
  Closed: "bg-gray-200 text-gray-700",
};

const priorityColors = {
  Low: "bg-gray-100 text-gray-600",
  Medium: "bg-blue-100 text-blue-700",
  High: "bg-orange-100 text-orange-700",
  Urgent: "bg-red-100 text-red-700",
};

const transitions = {
  Open: ["In Progress"],
  "In Progress": ["Resolved"],
  Resolved: ["Closed", "Open"],
  Closed: ["Open"],
};

// ========================================
// DATE FORMATTING
// ========================================

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isFinite(+date)
    ? date.toLocaleString("en-IN")
    : "—";
}

// ========================================
// INFORMATION FIELD
// ========================================

function Info({ label, value, icon: Icon }) {
  return (
    <div className="flex items-start gap-3">
      {Icon && (
        <div className="rounded-lg bg-purple-50 p-2 text-purple-700">
          <Icon size={17} />
        </div>
      )}

      <div className="min-w-0">
        <p className="text-xs text-gray-500">
          {label}
        </p>

        <p className="mt-1 break-words font-medium text-gray-800">
          {value || "—"}
        </p>
      </div>
    </div>
  );
}

// ========================================
// SUMMARY CARD
// ========================================

function SummaryCard({
  label,
  value,
  icon: Icon,
  color,
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4">
      <div className={`rounded-xl p-3 ${color}`}>
        <Icon size={22} />
      </div>

      <div>
        <p className="text-xs text-gray-500">
          {label}
        </p>

        <p className="mt-1 text-xl font-bold">
          {value}
        </p>
      </div>
    </div>
  );
}

// ========================================
// MAIN TICKET DETAILS
// ========================================

export default function TicketDetails() {
  const { id } = useParams();
  return <RecordPage key={id} id={id} />;
}

function RecordPage({ id }) {

  const { user } = useOutletContext();

  const userId = user?._id || user?.id;

  const isAdmin = user?.role === "Admin";

  const {
    record: r,
    error,
    reload,
  } = useRecord(
    "/service-tickets/" + id,
    "ticket"
  );

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const [tab, setTab] = useState("Linked Tasks");

  const [modal, setModal] = useState("");

  const [busy, setBusy] = useState(false);

  const [failure, setFailure] = useState("");

  const [selectedStatus, setSelectedStatus] =
    useState("");

  const [taskRevision, setTaskRevision] =
    useState(0);

  if (!r) {
    return (
      <Shell>
        <p className="p-6">
          {error || "Loading ticket…"}
        </p>
      </Shell>
    );
  }

  // ========================================
  // PERMISSIONS
  // ========================================

  const isCreator =
    String(r.createdBy) === String(userId);

  const canCloseOrReopen =
    isAdmin || isCreator;

  const active = [
    "Open",
    "In Progress",
  ].includes(r.status);

  const overdue =
    active &&
    Boolean(r.due) &&
    new Date(r.due).getTime() < now;

  const availableStatuses = (
    r.nextStatuses ||
    transitions[r.status] ||
    []
  ).filter(
    (status) =>
      !["Closed", "Open"].includes(status) ||
      canCloseOrReopen
  );

  const taskSummary = r.taskSummary || {
    total: 0,
    completed: 0,
    pending: 0,
  };

  const progress = taskSummary.total
    ? Math.round(
        (taskSummary.completed /
          taskSummary.total) *
          100
      )
    : 0;

  // ========================================
  // OPEN MODALS
  // ========================================

  function openStatus(status) {
    setFailure("");

    setSelectedStatus(
      status || availableStatuses[0] || ""
    );

    setModal("status");
  }

  function openEscalation() {
    setFailure("");
    setModal("escalation");
  }

  // ========================================
  // UPDATE STATUS
  // ========================================

  async function updateStatus(e) {
    e.preventDefault();

    setBusy(true);
    setFailure("");

    try {
      const data = Object.fromEntries(
        new FormData(e.currentTarget)
      );

      await axios.patch(
        `${api}/${id}/status`,
        {
          status: selectedStatus,
          remark: data.remark,
          updatedAt: r.updatedAt,
        },
        auth()
      );

      setModal("");

      reload();

      setTaskRevision((old) => old + 1);
    } catch (err) {
      setFailure(
        err.response?.data?.message ||
          "Unable to update ticket status."
      );
    } finally {
      setBusy(false);
    }
  }

  // ========================================
  // ESCALATION
  // ========================================

  async function updateEscalation(e) {
    e.preventDefault();

    setBusy(true);
    setFailure("");

    try {
      const data = Object.fromEntries(
        new FormData(e.currentTarget)
      );

      await axios.patch(
        `${api}/${id}/escalation`,
        {
          escalated: !r.isEscalated,
          reason: data.reason,
        },
        auth()
      );

      setModal("");

      reload();
    } catch (err) {
      setFailure(
        err.response?.data?.message ||
          "Unable to update escalation."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <RecordLayout path="/service-tickets"><main className="crm-page ticket-page space-y-3">

        {/* PAGE HEADER */}

        <div className="record-actions flex flex-wrap items-center justify-between gap-3">

          <div>
            <Link
              to="/service-tickets"
              className="mb-3 flex items-center gap-2 text-sm text-purple-700"
            >
              <ArrowLeft size={17} />
              Back to Service Tickets
            </Link>

            <h1 className="text-2xl font-semibold text-gray-800">
              Service Ticket Details
            </h1>

            <p className="mt-1 text-gray-500">
              Manage ticket resolution and activity.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">

            <button
              className={button}
              disabled={busy}
              onClick={reload}
            >
              Refresh
            </button>

            {active && !r.isEscalated && (
              <button
                className="flex items-center gap-2 rounded-lg border border-orange-300 px-4 py-2 text-orange-700 hover:bg-orange-50"
                onClick={openEscalation}
              >
                <ShieldAlert size={17} />
                Escalate Ticket
              </button>
            )}

            {active &&
              r.isEscalated &&
              isAdmin && (
                <button
                  className={button}
                  onClick={openEscalation}
                >
                  Clear Escalation
                </button>
              )}

            {availableStatuses.includes("Open") && (
              <button
                className="flex items-center gap-2 rounded-lg border border-purple-300 px-4 py-2 text-purple-700 hover:bg-purple-50"
                onClick={() => openStatus("Open")}
              >
                <RotateCcw size={17} />
                Reopen Ticket
              </button>
            )}

            {availableStatuses.some(
              (status) => status !== "Open"
            ) && (
              <button
                className="rounded-lg bg-[#6a0dad] px-5 py-2 text-white hover:bg-purple-800"
                onClick={() =>
                  openStatus(
                    availableStatuses.find(
                      (status) => status !== "Open"
                    )
                  )
                }
              >
                Update Status
              </button>
            )}
          </div>
        </div>

        {/* ALERTS */}

        {overdue && (
          <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            <Clock size={20} />

            <div>
              <p className="font-semibold">
                Ticket Overdue
              </p>

              <p className="text-xs">
                The resolution due date has passed.
              </p>
            </div>
          </div>
        )}

        {r.isEscalated && (
          <div className="flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-800">
            <AlertTriangle size={20} />

            <div>
              <p className="font-semibold">
                Escalated Ticket
              </p>

              <p className="mt-1">
                {r.escalationReason}
              </p>

              <p className="mt-1 text-xs">
                Escalated by {r.escalatedByName}
                {" · "}
                {formatDate(r.escalatedAt)}
              </p>
            </div>
          </div>
        )}

        {/* TICKET INFORMATION */}

        <section className="record-header rounded-xl border border-gray-200 bg-white p-6">

          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-5">

            <div>
              <p className="font-semibold text-purple-700">
                T-{id.slice(-6).toUpperCase()}
              </p>

              <h2 className="mt-2 text-xl font-semibold">
                {r.subject}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">

              <span
                className={`rounded-full px-4 py-1.5 text-xs font-medium ${
                  statusColors[r.status] || ""
                }`}
              >
                {r.status}
              </span>

              <span
                className={`rounded-full px-4 py-1.5 text-xs font-medium ${
                  priorityColors[r.priority] || ""
                }`}
              >
                {r.priority}
              </span>

              {r.isEscalated && (
                <span className="rounded-full bg-orange-100 px-4 py-1.5 text-xs text-orange-700">
                  Escalated
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

            <Info
              label="Customer"
              value={r.customer}
              icon={User}
            />

            <Info
              label="Company"
              value={r.company}
              icon={Building2}
            />

            <Info
              label="Assigned To"
              value={r.assignedTo}
              icon={User}
            />

            <Info
              label="Issue Type"
              value={r.issueType}
              icon={FileText}
            />

            <Info
              label="Ticket Date"
              value={formatDate(r.date)}
              icon={CalendarDays}
            />

            <Info
              label="Resolution Due Date"
              value={formatDate(r.due)}
              icon={Clock}
            />

          </div>

          <div className="mt-6 rounded-xl bg-gray-50 p-4">
            <p className="mb-2 font-semibold">
              Issue Description
            </p>

            <p className="whitespace-pre-wrap text-gray-600">
              {r.description}
            </p>
          </div>

          {r.orderId && (
            <div className="mt-4">
              <Link
                to={`/sales-orders/${r.orderId}`}
                className="font-medium text-purple-700 hover:underline"
              >
                View Related Sales Order
              </Link>
            </div>
          )}
        </section>

        {/* TASK SUMMARY */}

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">

          <SummaryCard
            label="Linked Tasks"
            value={taskSummary.total}
            icon={ClipboardList}
            color="bg-purple-100 text-purple-700"
          />

          <SummaryCard
            label="Completed Tasks"
            value={taskSummary.completed}
            icon={CheckCircle2}
            color="bg-green-100 text-green-700"
          />

          <SummaryCard
            label="Outstanding Tasks"
            value={taskSummary.pending}
            icon={Clock}
            color="bg-orange-100 text-orange-700"
          />

          <SummaryCard
            label="Times Reopened"
            value={r.reopenCount || 0}
            icon={RotateCcw}
            color="bg-blue-100 text-blue-700"
          />

        </div>

        {/* RESOLUTION PROGRESS */}

        <section className="rounded-xl border border-gray-200 bg-white p-5">

          <div className="mb-3 flex justify-between">

            <p className="font-semibold">
              Resolution Task Progress
            </p>

            <p className="font-semibold text-purple-700">
              {progress}%
            </p>

          </div>

          <div className="h-3 overflow-hidden rounded-full bg-purple-100">
            <div
              className="h-full rounded-full bg-[#6a0dad] transition-all"
              style={{
                width: `${progress}%`,
              }}
            />
          </div>

          <p className="mt-3 text-xs text-gray-500">
            {taskSummary.total === 0
              ? "No linked resolution tasks."
              : `${taskSummary.completed} of ${taskSummary.total} linked tasks completed.`}
          </p>

          {taskSummary.pending > 0 && (
            <p className="mt-2 text-xs text-orange-700">
              Complete all linked tasks before resolving
              or closing this ticket.
            </p>
          )}

          <button
            className="mt-3 text-xs font-medium text-purple-700 hover:underline"
            onClick={reload}
          >
            Refresh task progress
          </button>

        </section>

        {/* RESOLUTION INFORMATION */}

        {(r.resolvedAt || r.closedAt || r.reopenedAt) && (
          <section className="grid gap-4 md:grid-cols-2">

            {r.resolvedAt && (
              <div className="rounded-xl border border-green-200 bg-green-50 p-5">

                <h3 className="mb-3 font-semibold text-green-800">
                  Resolution Information
                </h3>

                <p>{r.resolutionRemark}</p>

                <p className="mt-2 text-xs text-gray-600">
                  Resolved by: {r.resolvedByName}
                </p>

                <p className="text-xs text-gray-600">
                  {formatDate(r.resolvedAt)}
                </p>

              </div>
            )}

            {r.closedAt && (
              <div className="rounded-xl border border-gray-200 bg-white p-5">

                <h3 className="mb-3 font-semibold">
                  Closure Information
                </h3>

                <p>{r.closureRemark}</p>

                <p className="mt-2 text-xs text-gray-600">
                  Closed by: {r.closedByName}
                </p>

                <p className="text-xs text-gray-600">
                  {formatDate(r.closedAt)}
                </p>

              </div>
            )}

            {r.reopenedAt && (
              <div className="rounded-xl border border-purple-200 bg-purple-50 p-5">

                <h3 className="mb-3 font-semibold text-purple-700">
                  Last Reopening
                </h3>

                <p>{r.reopenReason}</p>

                <p className="mt-2 text-xs text-gray-600">
                  Reopened by: {r.reopenedByName}
                </p>

                <p className="text-xs text-gray-600">
                  {formatDate(r.reopenedAt)}
                </p>

              </div>
            )}

          </section>
        )}

        {/* TICKET TABS */}

        <section className="record-body rounded-xl border border-gray-200 bg-white p-5">

          <Tabs
            names={[
              "Linked Tasks",
              "Activity",
              "Resolution History",
              "Escalation History",
              "Attachments",
            ]}
            tab={tab}
            setTab={(name) => {
              setTab(name);

              reload();
            }}
          />

          {/* LINKED TASKS */}

          {tab === "Linked Tasks" && (
            active ? (
              <TaskList
                key={`${id}-${taskRevision}`}
                ticketId={id}
              />
            ) : (
              <div className="rounded-lg bg-gray-50 p-5 text-gray-600">
                <p className="font-medium">
                  This ticket is {r.status.toLowerCase()}.
                </p>

                <p className="mt-2 text-xs">
                  Reopen the ticket before managing
                  resolution tasks here.
                </p>
              </div>
            )
          )}

          {/* SHARED COMPONENTS */}

          <Collaboration
            tab={tab}
            setTab={setTab}
            record={r}
            api={api}
            reload={reload}
          />

          {/* RESOLUTION HISTORY */}

          {tab === "Resolution History" && (
            <div className="space-y-3">

              {[...(r.resolutionHistory || [])]
                .reverse()
                .map((item) => (
                  <div
                    key={item._id}
                    className="rounded-xl border border-gray-200 p-4"
                  >

                    <div className="flex flex-wrap items-center justify-between gap-2">

                      <div className="flex items-center gap-2">

                        {item.previousStatus && (
                          <>
                            <span className="text-gray-500">
                              {item.previousStatus}
                            </span>

                            <span>→</span>
                          </>
                        )}

                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            statusColors[item.status] || ""
                          }`}
                        >
                          {item.status}
                        </span>

                      </div>

                      <span className="text-xs text-gray-500">
                        {formatDate(item.date)}
                      </span>

                    </div>

                    <p className="mt-3 whitespace-pre-wrap">
                      {item.remark}
                    </p>

                    <p className="mt-2 text-xs text-gray-500">
                      Updated by {item.name}
                    </p>

                  </div>
                ))}

              {!r.resolutionHistory?.length && (
                <p className="py-5 text-center text-gray-500">
                  No resolution history available.
                </p>
              )}

            </div>
          )}

          {/* ESCALATION HISTORY */}

          {tab === "Escalation History" && (
            <div className="space-y-3">

              {[...(r.escalationHistory || [])]
                .reverse()
                .map((item) => (
                  <div
                    key={item._id}
                    className="rounded-xl border border-gray-200 p-4"
                  >

                    <div className="flex flex-wrap items-center justify-between gap-2">

                      <span
                        className={`rounded-full px-3 py-1 text-xs ${
                          item.action === "Escalated"
                            ? "bg-orange-100 text-orange-700"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {item.action}
                      </span>

                      <span className="text-xs text-gray-500">
                        {formatDate(item.date)}
                      </span>

                    </div>

                    <p className="mt-3 whitespace-pre-wrap">
                      {item.reason}
                    </p>

                    <p className="mt-2 text-xs text-gray-500">
                      Updated by {item.name}
                    </p>

                  </div>
                ))}

              {!r.escalationHistory?.length && (
                <p className="py-5 text-center text-gray-500">
                  No escalation history available.
                </p>
              )}

            </div>
          )}

        </section>

        {/* STATUS UPDATE MODAL */}

        {modal === "status" && (
          <Popup
            title={
              selectedStatus === "Open"
                ? "Reopen Ticket"
                : "Update Ticket Status"
            }
            action={
              selectedStatus === "Open"
                ? "Reopen Ticket"
                : "Update Status"
            }
            submit={updateStatus}
            error={failure}
            busy={busy}
            close={() => setModal("")}
          >

            <div className="rounded-lg bg-purple-50 p-3 text-purple-700">
              Current Status: {r.status}
            </div>

            <label className="block">

              New Status

              <select
                className={input}
                value={selectedStatus}
                required
                onChange={(e) =>
                  setSelectedStatus(e.target.value)
                }
              >

                {availableStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status === "Open"
                      ? "Reopen — Open"
                      : status}
                  </option>
                ))}

              </select>

            </label>

            <label className="block">

              {selectedStatus === "Open"
                ? "Reopening Reason"
                : selectedStatus === "Resolved"
                ? "Resolution Remark"
                : selectedStatus === "Closed"
                ? "Closure Remark"
                : "Update Remark"}

              <textarea
                className={input}
                name="remark"
                rows={4}
                required
                maxLength={1000}
                placeholder="Enter reason or remark..."
              />

            </label>

            {["Resolved", "Closed"].includes(
              selectedStatus
            ) && (
              <div className="rounded-lg bg-orange-50 p-3 text-xs text-orange-800">
                All linked resolution tasks must be
                completed. The server will verify their
                latest status before saving.
              </div>
            )}

          </Popup>
        )}

        {/* ESCALATION MODAL */}

        {modal === "escalation" && (
          <Popup
            title={
              r.isEscalated
                ? "Clear Escalation"
                : "Escalate Ticket"
            }
            action={
              r.isEscalated
                ? "Clear Escalation"
                : "Escalate"
            }
            submit={updateEscalation}
            error={failure}
            busy={busy}
            close={() => setModal("")}
          >

            <div className="rounded-lg bg-orange-50 p-4 text-orange-800">
              {r.isEscalated
                ? "Provide a reason for clearing this escalation."
                : "Flag this ticket for additional attention."}
            </div>

            <label className="block">

              Reason

              <textarea
                className={input}
                name="reason"
                required
                rows={4}
                maxLength={1000}
                placeholder="Enter reason..."
              />

            </label>

          </Popup>
        )}

      </main></RecordLayout>
    </Shell>
  );
}