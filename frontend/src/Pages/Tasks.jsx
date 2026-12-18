import { SummaryGroup } from "../components/WorkspaceUI";
import "../workspace.css";
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import axios from "axios";

import {
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertCircle,
  Bell,
  Plus,
  Search,
  Pencil,
  Trash2,
  Users,
  CalendarDays,
  X,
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

const api = apiRoot + "/tasks";

const choices = {
  type: [
    "Follow-up",
    "Approval",
    "Documentation",
    "Dispatch",
    "Payment",
    "Site Visit",
    "Internal",
    "Personal Work",
    "Review",
    "Meeting Action Point",
  ],

  status: ["Pending", "In Progress", "Waiting"],

  priority: ["Low", "Medium", "High", "Urgent"],

  repeat: [
    "None",
    "Monthly",
    "Weekly",
    "Daily",
    "Custom",
    "Weekdays",
  ],
};

const statusColors = {
  Pending: "bg-yellow-100 text-yellow-700",
  "In Progress": "bg-blue-100 text-blue-700",
  Waiting: "bg-orange-100 text-orange-700",
  Completed: "bg-green-100 text-green-700",
};

const priorityColors = {
  Low: "bg-gray-100 text-gray-600",
  Medium: "bg-blue-100 text-blue-700",
  High: "bg-orange-100 text-orange-700",
  Urgent: "bg-red-100 text-red-700",
};

// ========================================
// HELPERS
// ========================================

function localTime(value) {
  if (!value) return "";

  const date = new Date(value);

  if (!Number.isFinite(+date)) return "";

  return new Date(
    +date - date.getTimezoneOffset() * 60000
  )
    .toISOString()
    .slice(0, 16);
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isFinite(+date)
    ? date.toLocaleString("en-IN")
    : "—";
}

function isOverdue(task, now = Date.now()) {
  return (
    task.status !== "Completed" &&
    new Date(task.due).getTime() < now
  );
}

function isReminderDue(task, now = Date.now()) {
  return (
    task.status !== "Completed" &&
    task.reminderEnabled &&
    task.reminderAt &&
    new Date(task.reminderAt).getTime() <= now
  );
}

// ========================================
// TASK FORM
// ========================================

function TaskForm({
  task,
  close,
  save,
  error,
  busy,
}) {
  const { record: people } = useRecord(
    "/quotations/assignees",
    "users"
  );

  const { user } = useOutletContext();

  const userId = user._id || user.id;

  const isAdmin = user.role === "Admin";

  const canSetProof =
    !task ||
    isAdmin ||
    String(task.createdBy) === String(userId);

  const [repeat, setRepeat] = useState(
    task?.repeat || "None"
  );

  const [reminderEnabled, setReminderEnabled] =
    useState(Boolean(task?.reminderEnabled));

  const [proofRequired, setProofRequired] =
    useState(Boolean(task?.proofRequired));

  const [validationError, setValidationError] =
    useState("");

  const submitForm = (e) => {
    e.preventDefault();

    setValidationError("");

    const data = Object.fromEntries(
      new FormData(e.currentTarget)
    );

    const start = new Date(data.start);
    const due = new Date(data.due);

    if (
      !Number.isFinite(+start) ||
      !Number.isFinite(+due) ||
      start > due
    ) {
      setValidationError(
        "Choose valid start and due dates."
      );
      return;
    }

    let reminderAt = null;

    if (reminderEnabled) {
      const reminder = new Date(data.reminderAt);

      if (
        !Number.isFinite(+reminder) ||
        reminder > due
      ) {
        setValidationError(
          "Reminder must be before or equal to the due date."
        );
        return;
      }

      reminderAt = reminder.toISOString();
    }

    save({
      ...data,

      assignedTo:
        data.assignedTo ||
        task?.assignedTo ||
        userId,

      start: start.toISOString(),

      due: due.toISOString(),

      repeat,

      interval:
        repeat === "Custom"
          ? Number(data.interval)
          : 1,

      reminderEnabled,
      reminderAt,
      proofRequired,

      action: "edit",

      updatedAt: task?.updatedAt,
    });
  };

  const fields = [
    ["title", "Task Name"],
    ["description", "Task Description"],
    ["type", "Task Type"],
    ["department", "Department"],
    ["assignedTo", "Assigned To"],
    ["priority", "Priority"],
    ["status", "Status"],
    ["start", "Start Date & Time"],
    ["due", "Due Date & Time"],
    ["repeat", "Repeat Task"],
  ];

  return (
    <Popup
      title={task ? "Edit Task" : "Create Task"}
      close={close}
      error={validationError || error}
      busy={busy}
      submit={submitForm}
    >
      {fields.map(([key, label]) => (
        <label
          key={key}
          className="grid grid-cols-[34%_1fr] items-center gap-2 text-xs"
        >
          {label}

          {key === "description" ? (
            <textarea
              className={input}
              name={key}
              rows={3}
              maxLength={4000}
              defaultValue={task?.description}
            />
          ) : key === "assignedTo" ? (
            <select
              name={key}
              className={input}
              key={people?.length}
              defaultValue={
                task?.assignedTo || userId
              }
              disabled={!isAdmin}
              required
            >
              {!people?.some(
                (u) =>
                  String(u._id) ===
                  String(task?.assignedTo || userId)
              ) && (
                <option
                  value={task?.assignedTo || userId}
                >
                  {task?.assigneeName ||
                    user.name ||
                    "Myself"}
                </option>
              )}

              {people?.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}
                </option>
              ))}
            </select>
          ) : choices[key] ? (
            <select
              name={key}
              className={input}
              defaultValue={
                task?.[key] ||
                (key === "priority"
                  ? "Medium"
                  : key === "repeat"
                  ? "None"
                  : undefined)
              }
              onChange={(e) => {
                if (key === "repeat") {
                  setRepeat(e.target.value);
                }
              }}
            >
              {choices[key].map((choice) => (
                <option key={choice}>
                  {choice}
                </option>
              ))}
            </select>
          ) : ["start", "due"].includes(key) ? (
            <input
              type="datetime-local"
              className={input}
              required
              name={key}
              defaultValue={localTime(task?.[key])}
            />
          ) : (
            <input
              className={input}
              name={key}
              required={key === "title"}
              maxLength={key === "title" ? 200 : 120}
              defaultValue={task?.[key]}
            />
          )}
        </label>
      ))}

      {repeat === "Custom" && (
        <label className="grid grid-cols-[34%_1fr] items-center gap-2 text-xs">
          Repeat every (days)

          <input
            className={input}
            required
            name="interval"
            type="number"
            min="1"
            max="365"
            defaultValue={task?.interval || 1}
          />
        </label>
      )}

      <div className="space-y-3 rounded-xl border border-purple-100 bg-purple-50 p-4">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={reminderEnabled}
            onChange={(e) =>
              setReminderEnabled(e.target.checked)
            }
          />

          <Bell size={16} />

          Enable reminder
        </label>

        {reminderEnabled && (
          <input
            type="datetime-local"
            name="reminderAt"
            required
            className={input}
            defaultValue={localTime(
              task?.reminderAt
            )}
          />
        )}

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={proofRequired}
            disabled={!canSetProof}
            onChange={(e) =>
              setProofRequired(e.target.checked)
            }
          />

          Require completion proof
        </label>
      </div>
    </Popup>
  );
}

// ========================================
// TASK DETAILS
// ========================================

function TaskDetails({ id, close, refresh }) {
  const { user } = useOutletContext();

  const isAdmin = user.role === "Admin";

  const userId = user._id || user.id;

  const {
    record: r,
    error,
    reload,
  } = useRecord("/tasks/" + id, "task");

  const { record: people } = useRecord(
    "/quotations/assignees",
    "users"
  );

  const [tab, setTab] = useState("Comments");
  const [modal, setModal] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [proofIds, setProofIds] = useState([]);
  const [watcherId, setWatcherId] = useState("");
  const [newText, setNewText] = useState("");

  const [editingItem, setEditingItem] =
    useState(null);

  const [checklistText, setChecklistText] =
    useState("");

  async function submit(data) {
    setBusy(true);
    setFailure("");

    try {
      await axios.patch(
        api + "/" + id,
        data,
        auth()
      );

      setModal("");
      setEditingItem(null);

      refresh();
      reload();

      return true;
    } catch (err) {
      setFailure(
        err.response?.data?.message ||
          "Task update failed"
      );

      return false;
    } finally {
      setBusy(false);
    }
  }

  const done = r?.status === "Completed";

  const canDeleteChecklist =
    isAdmin ||
    String(r?.createdBy) === String(userId);

  const checklist = r?.checklist || [];

  const completedItems = checklist.filter(
    (item) => item.done
  ).length;

  const progress = checklist.length
    ? Math.round(
        (completedItems / checklist.length) * 100
      )
    : 0;

  function openModal(name) {
    setFailure("");
    setModal(name);
  }

  if (modal === "edit") {
    return (
      <TaskForm
        task={r}
        close={() => setModal("")}
        error={failure}
        busy={busy}
        save={submit}
      />
    );
  }

  // ========================================
  // COMPLETE TASK POPUP
  // ========================================

  if (modal === "complete") {
    return (
      <Popup
        title="Mark as Complete"
        action="Mark as Complete"
        error={failure}
        busy={busy}
        close={() => setModal("")}
        submit={(e) => {
          e.preventDefault();

          if (
            r.proofRequired &&
            !proofIds.length
          ) {
            setFailure(
              "Select a completion proof attachment."
            );
            return;
          }

          submit({
            action: "complete",
            text: e.currentTarget.elements.remark.value,
            proofIds,
          });
        }}
      >
        <label className="grid gap-2 font-medium sm:grid-cols-[140px_1fr]">
          Completion remark *

          <textarea
            required
            className={input}
            name="remark"
            rows={4}
            maxLength={1000}
          />
        </label>

        <dl className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <dt className="font-medium">Completed on</dt><dd>Recorded when you confirm</dd>
          <dt className="font-medium">Completed by</dt><dd>{user.name}</dd>
        </dl>
        <div className="space-y-2 rounded-lg border border-dashed border-purple-400 bg-purple-50 p-4">
          <p className="font-semibold">
            Completion proof
            {r.proofRequired
              ? " (Required)"
              : " (Optional)"}
          </p>

          {(r.attachments || []).map((file) => (
            <label
              key={file._id}
              className="flex items-center gap-2"
            >
              <input
                type="checkbox"
                checked={proofIds.includes(file._id)}
                onChange={(e) => {
                  setFailure("");
                  setProofIds((old) =>
                    e.target.checked
                      ? [...old, file._id]
                      : old.filter(
                          (id) => id !== file._id
                        )
                  );
                }}
              />

              <span className="break-all">
                {file.name}
              </span>
            </label>
          ))}

          {!r.attachments?.length && (
            <p className="text-gray-500">
              No attachments uploaded.
            </p>
          )}

          <button
            type="button"
            className="text-xs font-medium text-purple-700"
            onClick={() => {
              setModal("");
              setTab("Attachments");
            }}
          >
            Go to Attachments
          </button>
        </div>



        {r.repeat !== "None" && (
          <p className="rounded-lg bg-purple-50 p-3 text-xs text-purple-700">
            Completing this task will create its
            next recurring occurrence.
          </p>
        )}
      </Popup>
    );
  }

  // ========================================
  // TASK DETAILS DIALOG
  // ========================================

  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();

        if (!busy) close();
      }}
      className="crm-popup m-auto max-h-[90vh] w-[min(96vw,850px)] overflow-y-auto rounded-2xl p-4 sm:p-5 text-sm backdrop:bg-black/30"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-purple-200 pb-3">
        <div>
          <h2 className="text-lg font-semibold text-purple-700">
            Task Details
          </h2>

          <p className="text-xs text-gray-500">
            #{id.slice(-6).toUpperCase()}
          </p>
        </div>

        <button
          onClick={close}
          disabled={busy}
          aria-label="Close task details"
          className="rounded-lg p-2 hover:bg-gray-100"
        >
          <X size={20} />
        </button>
      </div>

      {!r ? (
        error || "Loading…"
      ) : (
        <>
          {!done && (
            <div className="mb-4 flex flex-wrap justify-end gap-2">
              <select
                className="rounded-lg border px-3 py-2 text-xs"
                value={r.status}
                disabled={busy}
                onChange={(e) =>
                  submit({
                    action: "status",
                    status: e.target.value,
                  })
                }
              >
                {choices.status.map((status) => (
                  <option key={status}>
                    {status}
                  </option>
                ))}
              </select>

              <button
                className={button}
                disabled={busy}
                onClick={() => openModal("edit")}
              >
                Edit Task
              </button>

              <button
                disabled={busy}
                className="rounded-lg bg-[#6a0dad] px-4 py-2 text-xs text-white disabled:opacity-50"
                onClick={() => {
                  if (
                    checklist.some(
                      (item) => !item.done
                    )
                  ) {
                    setFailure(
                      "Complete all checklist items first."
                    );
                    return;
                  }

                  setProofIds([]);
                  openModal("complete");
                }}
              >
                Mark as Complete
              </button>
            </div>
          )}

          <div className="mb-5 space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-lg font-semibold">
                {r.title}
              </h2>

              <span
                className={`rounded-full px-3 py-1 text-xs ${statusColors[r.status]}`}
              >
                {r.status}
              </span>

              <span
                className={`rounded-full px-3 py-1 text-xs ${priorityColors[r.priority]}`}
              >
                {r.priority}
              </span>
            </div>

            <p className="whitespace-pre-wrap text-gray-600">
              {r.description || "No description"}
            </p>

            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              {[
                ["Assigned To", r.assigneeName],
                ["Department", r.department],
                ["Task Type", r.type],
                ["Repeat", r.repeat],
                ["Start Date", formatDate(r.start)],
                ["Due Date", formatDate(r.due)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-gray-500">
                    {label}
                  </p>

                  <p className="mt-1 font-medium">
                    {value || "—"}
                  </p>
                </div>
              ))}
            </div>

            {isOverdue(r) && (
              <p className="flex items-center gap-2 text-xs font-medium text-red-600">
                <AlertCircle size={15} />
                This task is overdue.
              </p>
            )}

            {r.reminderEnabled && (
              <p className="flex items-center gap-2 text-xs text-purple-700">
                <Bell size={15} />
                Reminder: {formatDate(r.reminderAt)}
              </p>
            )}

            {r.proofRequired && (
              <p className="text-xs font-medium text-purple-700">
                Completion proof required
              </p>
            )}

            {done && (
              <div className="rounded-lg bg-green-50 p-3 text-green-800">
                <p className="font-semibold">
                  Completion Remark
                </p>

                <p>{r.completionRemark}</p>

                <p className="mt-2 text-xs">
                  Completed:{" "}
                  {formatDate(r.completedAt)}
                </p>

                <p className="text-xs">
                  Proof references:{" "}
                  {r.completionProofIds?.length || 0}
                </p>
              </div>
            )}
          </div>

          <Tabs
            names={[
              "Comments",
              "Checklist",
              "Attachments",
              "Watchers",
              "Activity",
            ]}
            tab={tab}
            setTab={(name) => {
              setFailure("");
              setNewText("");
              setTab(name);
            }}
          />

          <Collaboration
            tab={tab}
            setTab={setTab}
            record={r}
            api={api}
            reload={reload}
          />

          {/* COMMENTS */}

          {tab === "Comments" && (
            <div className="space-y-3">
              {(r.comments || []).map((comment) => (
                <div
                  key={comment._id}
                  className="rounded-lg border bg-gray-50 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {comment.name}
                    </p>

                    <span className="text-xs text-gray-500">
                      {formatDate(comment.date)}
                    </span>
                  </div>

                  <p className="mt-2 whitespace-pre-wrap">
                    {comment.text}
                  </p>
                </div>
              ))}

              {!r.comments?.length && (
                <p className="text-gray-500">
                  No comments yet.
                </p>
              )}
            </div>
          )}

          {/* CHECKLIST */}

          {tab === "Checklist" && (
            <div className="space-y-3">
              <div className="rounded-lg bg-purple-50 p-4">
                <div className="mb-2 flex justify-between text-xs">
                  <span>Checklist Progress</span>

                  <span>
                    {completedItems}/{checklist.length}
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-purple-100">
                  <div
                    className="h-full rounded-full bg-purple-700"
                    style={{
                      width: `${progress}%`,
                    }}
                  />
                </div>
              </div>

              {checklist.map((item) => (
                <div
                  key={item._id}
                  className="flex items-center gap-3 rounded-lg border p-3"
                >
                  <input
                    type="checkbox"
                    aria-label={item.text}
                    disabled={busy || done}
                    checked={item.done}
                    onChange={(e) =>
                      submit({
                        action: "toggle",
                        id: item._id,
                        done: e.target.checked,
                      })
                    }
                  />

                  {editingItem === item._id ? (
                    <div className="flex flex-1 flex-wrap gap-2">
                      <input
                        className={input}
                        value={checklistText}
                        maxLength={300}
                        onChange={(e) =>
                          setChecklistText(
                            e.target.value
                          )
                        }
                      />

                      <button
                        className={button}
                        disabled={
                          busy ||
                          !checklistText.trim()
                        }
                        onClick={() =>
                          submit({
                            action: "editChecklist",
                            id: item._id,
                            text: checklistText,
                          })
                        }
                      >
                        Save
                      </button>

                      <button
                        disabled={busy}
                        onClick={() =>
                          setEditingItem(null)
                        }
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <span
                        className={`flex-1 ${
                          item.done
                            ? "text-gray-400 line-through"
                            : ""
                        }`}
                      >
                        {item.text}
                      </span>

                      {!done && !item.done && (
                        <>
                          <button
                            title="Edit checklist item"
                            aria-label="Edit checklist item"
                            disabled={busy}
                            className="text-purple-700"
                            onClick={() => {
                              setEditingItem(item._id);
                              setChecklistText(item.text);
                            }}
                          >
                            <Pencil size={16} />
                          </button>

                          {canDeleteChecklist && (
                            <button
                              title="Delete checklist item"
                              aria-label="Delete checklist item"
                              disabled={busy}
                              className="text-red-600"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    "Delete this checklist item?"
                                  )
                                ) {
                                  submit({
                                    action: "deleteChecklist",
                                    id: item._id,
                                  });
                                }
                              }}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              ))}

              {!checklist.length && (
                <p className="text-gray-500">
                  No checklist items.
                </p>
              )}
            </div>
          )}

          {/* WATCHERS */}

          {tab === "Watchers" && (
            <div className="space-y-3">
              <p className="text-xs text-gray-500">
                Watchers are recorded for monitoring.
                They do not receive automatic access
                or notifications.
              </p>

              {(r.watchers || []).map((watcher) => (
                <div
                  key={watcher._id}
                  className="flex items-center gap-3 rounded-lg border p-3"
                >
                  <div className="rounded-full bg-purple-100 p-2 text-purple-700">
                    <Users size={18} />
                  </div>

                  <div className="flex-1">
                    <p className="font-medium">
                      {watcher.name}
                    </p>

                    <p className="text-xs text-gray-500">
                      Added{" "}
                      {formatDate(watcher.addedAt)}
                    </p>
                  </div>

                  {isAdmin && !done && (
                    <button
                      disabled={busy}
                      title="Remove watcher"
                      aria-label="Remove watcher"
                      className="text-red-600"
                      onClick={() =>
                        submit({
                          action: "removeWatcher",
                          userId: watcher.userId,
                        })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}

              {!r.watchers?.length && (
                <p className="text-gray-500">
                  No watchers added.
                </p>
              )}

              {isAdmin && !done && (
                <form
                  className="flex gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();

                    const success = await submit({
                      action: "addWatcher",
                      userId: watcherId,
                    });

                    if (success) setWatcherId("");
                  }}
                >
                  <select
                    className={input}
                    aria-label="Select watcher"
                    value={watcherId}
                    required
                    onChange={(e) =>
                      setWatcherId(e.target.value)
                    }
                  >
                    <option value="">
                      Select watcher
                    </option>

                    {(people || [])
                      .filter(
                        (person) =>
                          !(r.watchers || []).some(
                            (watcher) =>
                              String(watcher.userId) ===
                              String(person._id)
                          )
                      )
                      .map((person) => (
                        <option
                          key={person._id}
                          value={person._id}
                        >
                          {person.name}
                        </option>
                      ))}
                  </select>

                  <button
                    className={button}
                    disabled={busy || !watcherId}
                  >
                    Add
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ADD COMMENT / CHECKLIST */}

          {(tab === "Comments" ||
            (tab === "Checklist" && !done)) && (
            <form
              className="mt-5 flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();

                const success = await submit({
                  action:
                    tab === "Comments"
                      ? "comment"
                      : "add",

                  text: newText,
                });

                if (success) setNewText("");
              }}
            >
              <input
                name="text"
                required
                value={newText}
                maxLength={
                  tab === "Comments" ? 4000 : 300
                }
                onChange={(e) =>
                  setNewText(e.target.value)
                }
                className={input}
                placeholder={
                  tab === "Comments"
                    ? "Write a comment…"
                    : "New checklist item"
                }
              />

              <button
                disabled={busy || !newText.trim()}
                className={button}
              >
                Add
              </button>
            </form>
          )}

          {failure && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-red-50 p-3 text-red-700"
            >
              {failure}
            </p>
          )}
        </>
      )}
    </dialog>
  );
}

// ========================================
// SUMMARY CARD
// ========================================

function SummaryCard({
  title,
  value,
  icon: Icon,
  color,
  onClick,
  active,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex min-w-0 items-center gap-2 rounded-xl border bg-white p-2 text-left [overflow-wrap:anywhere] transition sm:gap-3 sm:p-4 hover:shadow-sm ${
        active
          ? "border-purple-600"
          : "border-gray-200"
      }`}
    >
      <div className={`rounded-xl p-1 sm:p-3 ${color}`}>
        <Icon size={22} />
      </div>

      <div>
        <p className="text-xs text-gray-500">
          {title}
        </p>

        <p className="mt-1 text-2xl font-bold text-gray-800">
          {value}
        </p>
      </div>
    </button>
  );
}

// ========================================
// TASK LIST
// ========================================

export function TaskList({ ticketId }) {
  const {
    record: list,
    error,
    reload,
  } = useRecord(
    "/tasks" +
      (ticketId
        ? "?ticketId=" +
          encodeURIComponent(ticketId)
        : ""),
    "tasks"
  );

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [priority, setPriority] = useState("");
  const [dueFilter, setDueFilter] = useState("");
  const [quickFilter, setQuickFilter] = useState("");
  const [active, setActive] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(
      () => setNow(Date.now()),
      30000
    );

    return () => clearInterval(timer);
  }, []);

  const tasks = list || [];

  const summary = {
    total: tasks.length,

    pending: tasks.filter(
      (r) => r.status === "Pending"
    ).length,

    inProgress: tasks.filter(
      (r) => r.status === "In Progress"
    ).length,

    completed: tasks.filter(
      (r) => r.status === "Completed"
    ).length,

    overdue: tasks.filter(
      (r) => isOverdue(r, now)
    ).length,

    reminders: tasks.filter(
      (r) => isReminderDue(r, now)
    ).length,
  };

  const rows = tasks.filter((r) => {
    const matchesSearch = [
      r.title,
      r.description,
      r.assigneeName,
      r.department,
      r.priority,
      r.type,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesStatus =
      !filter || r.status === filter;

    const matchesPriority =
      !priority || r.priority === priority;

    const matchesQuick =
      !quickFilter ||
      (quickFilter === "Overdue"
        ? isOverdue(r, now)
        : quickFilter === "Reminders"
        ? isReminderDue(r, now)
        : r.status === quickFilter);

    const due = new Date(r.due);

    const today = new Date(now);

    const todayEnd = new Date(now);

    todayEnd.setHours(23, 59, 59, 999);

    const todayStart = new Date(now);

    todayStart.setHours(0, 0, 0, 0);

    const nextWeek = new Date(now);

    nextWeek.setDate(today.getDate() + 7);

    const matchesDue =
      !dueFilter ||
      (dueFilter === "Today"
        ? due >= todayStart && due <= todayEnd
        : dueFilter === "Overdue"
        ? isOverdue(r, now)
        : due >= today && due <= nextWeek);

    return (
      matchesSearch &&
      matchesStatus &&
      matchesPriority &&
      matchesQuick &&
      matchesDue
    );
  });

  async function create(data) {
    setBusy(true);
    setFailure("");

    try {
      const response = await axios.post(
        api,
        {
          ...data,
          ticketId,
        },
        auth()
      );

      reload();

      setActive(response.data.task._id);
    } catch (err) {
      setFailure(
        err.response?.data?.message ||
          "Could not create task"
      );
    } finally {
      setBusy(false);
    }
  }

  function selectQuick(value) {
    setFilter("");
    setDueFilter("");

    setQuickFilter((old) =>
      old === value ? "" : value
    );
  }

  function resetFilters() {
    setSearch("");
    setFilter("");
    setPriority("");
    setDueFilter("");
    setQuickFilter("");
  }

  const cards = [
    {
      title: "Total Tasks",
      value: summary.total,
      icon: ClipboardList,
      color: "bg-purple-100 text-purple-700",
      filter: "",
    },
    {
      title: "Pending",
      value: summary.pending,
      icon: Clock,
      color: "bg-yellow-100 text-yellow-700",
      filter: "Pending",
    },
    {
      title: "In Progress",
      value: summary.inProgress,
      icon: CalendarDays,
      color: "bg-blue-100 text-blue-700",
      filter: "In Progress",
    },
    {
      title: "Completed",
      value: summary.completed,
      icon: CheckCircle2,
      color: "bg-green-100 text-green-700",
      filter: "Completed",
    },
    {
      title: "Overdue",
      value: summary.overdue,
      icon: AlertCircle,
      color: "bg-red-100 text-red-700",
      filter: "Overdue",
    },
    {
      title: "Reminders Due",
      value: summary.reminders,
      icon: Bell,
      color: "bg-orange-100 text-orange-700",
      filter: "Reminders",
    },
  ];

  return (
    <div className="space-y-5 text-sm">
      {/* PAGE HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">
            {ticketId
              ? "Resolution Checklist"
              : "My Tasks"}
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Manage, assign and track your tasks.
          </p>
        </div>

        <button
          className="flex items-center gap-2 rounded-lg bg-[#6a0dad] px-5 py-2.5 text-white hover:bg-purple-800"
          onClick={() => {
            setFailure("");
            setActive("new");
          }}
        >
          <Plus size={18} />
          New Task
        </button>
      </div>

      {/* SUMMARY CARDS */}

      {!ticketId && (
          <SummaryGroup title="Task filters">
        <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          {cards.map((card) => (
            <SummaryCard
              key={card.title}
              title={card.title}
              value={card.value}
              icon={card.icon}
              color={card.color}
              active={quickFilter === card.filter}
              onClick={() =>
                selectQuick(card.filter)
              }
            />
          ))}
        </div>
          </SummaryGroup>
      )}

      {/* REMINDER BANNER */}

      {summary.reminders > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-800">
          <Bell size={20} />

          <p className="flex-1">
            You have {summary.reminders} task
            reminder(s) due.
          </p>

          <button
            className="font-semibold underline"
            onClick={() => {
              resetFilters();
              setQuickFilter("Reminders");
            }}
          >
            View Reminders
          </button>
        </div>
      )}

      {/* FILTERS */}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4">
        <div className="relative min-w-0 basis-full sm:min-w-[180px] sm:flex-1">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <input
            className="w-full rounded-lg border border-gray-200 py-2 pl-10 pr-3 outline-none focus:border-purple-500"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) =>
              setSearch(e.target.value)
            }
          />
        </div>

        <select
          className="rounded-lg border px-3 py-2"
          value={filter}
          onChange={(e) => {
            setQuickFilter("");
            setFilter(e.target.value);
          }}
        >
          <option value="">All Statuses</option>

          {[...choices.status, "Completed"].map(
            (status) => (
              <option key={status}>
                {status}
              </option>
            )
          )}
        </select>

        <select
          className="rounded-lg border px-3 py-2"
          value={priority}
          onChange={(e) =>
            setPriority(e.target.value)
          }
        >
          <option value="">All Priorities</option>

          {choices.priority.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>

        <select
          className="rounded-lg border px-3 py-2"
          value={dueFilter}
          onChange={(e) =>
            setDueFilter(e.target.value)
          }
        >
          <option value="">All Due Dates</option>
          <option>Today</option>
          <option>Next 7 Days</option>
          <option>Overdue</option>
        </select>

        <button
          className="rounded-lg border px-3 py-2 text-purple-700 hover:bg-purple-50"
          onClick={resetFilters}
        >
          Reset
        </button>
      </div>

      {/* TASK TABLE */}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
          <h2 className="font-semibold">
            Task List
          </h2>

          <p className="text-xs text-gray-500">
            Showing {rows.length} of {tasks.length}{" "}
            tasks
          </p>
        </div>

        <div className="crm-table directory-table" role="region" aria-label="Tasks" tabIndex={0}>
          <table className="w-full whitespace-nowrap text-left text-xs">
            <thead className="bg-purple-50 text-purple-800">
              <tr>
                {[
                  "Task ID",
                  "Task Description",
                  "Status",
                  "Priority",
                  "Task Type",
                  "Due Date",
                  "Assigned To",
                  "Department",
                  "Actions",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="px-4 py-4 font-semibold"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((r) => (
                <tr
                  key={r._id}
                  className="border-b border-gray-100 hover:bg-purple-50/50"
                >
                  <td className="px-4 py-4 text-gray-500">
                    TK-{r._id.slice(-6).toUpperCase()}
                  </td>

                  <td className="px-4 py-4">
                    <button
                      className="font-semibold text-purple-700 hover:underline"
                      onClick={() => setActive(r._id)}
                    >
                      {r.title}
                    </button>

                    {isReminderDue(r, now) && (
                      <p className="mt-1 flex items-center gap-1 text-orange-600">
                        <Bell size={12} />
                        Reminder due
                      </p>
                    )}
                  </td>

                  <td className="px-4 py-4">
                    <span
                      className={`rounded-full px-3 py-1 ${statusColors[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </td>

                  <td className="px-4 py-4">
                    <span
                      className={`rounded-full px-3 py-1 ${priorityColors[r.priority]}`}
                    >
                      {r.priority}
                    </span>
                  </td>

                  <td className="px-4 py-4">
                    {r.type}
                  </td>

                  <td className="px-4 py-4">
                    <p>{formatDate(r.due)}</p>

                    {isOverdue(r, now) && (
                      <span className="text-red-600">
                        Overdue
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-4">
                    {r.assigneeName || "—"}
                  </td>

                  <td className="px-4 py-4">
                    {r.department || "—"}
                  </td>

                  <td className="px-4 py-4">
                    <button
                      className="rounded-lg border border-purple-200 px-3 py-1.5 text-purple-700 hover:bg-purple-100"
                      onClick={() => setActive(r._id)}
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {error && (
          <p role="alert" className="p-4 text-red-600">
            {error}
          </p>
        )}

        {!rows.length && !error && (
          <div className="p-10 text-center text-gray-500">
            {!list
              ? "Loading tasks..."
              : "No matching tasks found."}
          </div>
        )}
      </div>

      {/* CREATE / DETAILS MODALS */}

      {active === "new" ? (
        <TaskForm
          save={create}
          close={() => setActive("")}
          error={failure}
          busy={busy}
        />
      ) : (
        active && (
          <TaskDetails
            key={active}
            id={active}
            close={() => setActive("")}
            refresh={reload}
          />
        )
      )}
    </div>
  );
}

// ========================================
// MAIN TASK PAGE
// ========================================

export default function Tasks() {
  return (
    <Shell>
      <main className="crm-page work-list p-4 md:p-6">
        <TaskList />
      </main>
    </Shell>
  );
}