import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Download, Eye, Paperclip, Plus, Trash2, X } from "lucide-react";

const extensions = ".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx";
const MB = 1024 * 1024;
const sizeLabel = bytes => bytes >= MB
  ? `${(bytes / MB).toFixed(2)} MB`
  : bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;

function Preview({ preview, close }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} onCancel={close} aria-label="Attachment preview"
      className="m-auto w-[90vw] max-w-4xl rounded-xl p-5 shadow-xl backdrop:bg-black/40">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h3 className="font-semibold break-all">{preview.name}</h3>
        <button onClick={close} aria-label="Close preview"><X size={20} /></button>
      </div>
      {preview.text !== undefined ? (
        <>
          <p className="text-xs text-gray-500 mb-3">
            Text preview · Up to 12,000 characters. Spreadsheets show up to 3 sheets, 50 rows and 16 columns.
          </p>
          <pre className="text-sm bg-gray-50 p-4 overflow-auto max-h-[65vh]">
            {preview.text || "No readable text. Download to view the original."}
          </pre>
        </>
      ) : preview.pdf ? (
        <iframe title={preview.name} src={preview.url} className="w-full h-[70vh]" />
      ) : (
        <img src={preview.url} alt={preview.name} className="max-h-[70vh] mx-auto object-contain" />
      )}
    </dialog>
  );
}

export default function QuotationAttachments({ url, attachments, getAuthConfig, onChange, proofIds = [] }) {
  const input = useRef(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function run(label, task) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(label);
    setError("");
    try {
      await task({ ...getAuthConfig(), signal: controller.signal });
    } catch (err) {
      if (axios.isCancel(err)) return;
      let data = err.response?.data;
      if (data instanceof Blob) {
        try { data = JSON.parse(await data.text()); } catch { data = null; }
      }
      setError(data?.message || err.message || "Attachment request failed.");
    } finally {
      request.current = null;
      setBusy("");
    }
  }

  function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!extensions.split(",").some(ext => file.name.toLowerCase().endsWith(ext))) {
      return setError("Choose a supported file type.");
    }
    if (!file.size || file.size > 5 * MB) return setError("Choose a non-empty file up to 5 MB.");
    const used = attachments.reduce((sum, item) => sum + item.size, 0);
    if (attachments.length >= 20 || used + file.size > 12 * MB) {
      return setError("This would exceed the record limit of 20 files or 12 MB.");
    }
    run("Uploading…", async config => {
      const form = new FormData();
      form.append("file", file);
      const { data } = await axios.post(url, form, config);
      onChange(data.attachments, data.updatedAt);
    });
  }

  function remove(file) {
    if (!window.confirm(`Delete "${file.name}" from this record?`)) return;
    run("Deleting…", async config => {
      const { data } = await axios.delete(`${url}/${file._id}`, config);
      onChange(data.attachments, data.updatedAt);
    });
  }

  function openFile(file, download) {
    run(download ? "Downloading…" : "Loading preview…", async config => {
      const { data } = await axios.get(`${url}/${file._id}`, {
        ...config, responseType: "blob", params: download ? {} : { preview: 1 },
      });
      if (download) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(data);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } else if (data.type.startsWith("text/plain")) {
        setPreview({ name: file.name, text: await data.text() });
      } else if (data.type === "application/pdf" || data.type.startsWith("image/")) {
        setPreview({ name: file.name, pdf: data.type === "application/pdf", url: URL.createObjectURL(data) });
      } else {
        throw new Error("Preview unavailable. Download to view the original.");
      }
    });
  }

  return (
    <section className="p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h2 className="font-semibold text-gray-800">Attachments</h2>
        <input ref={input} type="file" className="hidden" accept={extensions} onChange={upload} />
        <button disabled={!!busy} onClick={() => input.current.click()}
          className="flex items-center gap-2 px-4 py-2 bg-[#6a0dad] hover:bg-purple-800 text-white text-sm rounded-lg disabled:opacity-50">
          <Plus size={15} /> Add Attachment
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-5">
        PDF, JPG, PNG, GIF, WebP, DOC, DOCX, XLS or XLSX · 5 MB per file · 20 files and 12 MB per record
      </p>
      {busy && <p role="status" className="text-sm text-[#6a0dad] mb-3">{busy}</p>}
      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
      {!attachments.length && (
        <div className="border border-dashed border-gray-300 rounded-xl p-12 text-center text-sm text-gray-600">
          <Paperclip size={30} className="mx-auto text-purple-300 mb-3" />
          No attachments yet
        </div>
      )}
      <ul className="divide-y divide-purple-100">
        {attachments.map(file => (
          <li key={file._id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-gray-800 break-all">{file.name}</p>
              <p className="text-xs text-gray-500 mt-1 break-words">
                {sizeLabel(file.size)} · Uploaded by {file.uploadedByName} · {new Date(file.uploadedAt).toLocaleString("en-IN")}
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-[#6a0dad] font-medium">
              <button disabled={!!busy} onClick={() => openFile(file, false)}
                className="flex items-center gap-1 hover:underline disabled:opacity-50">
                <Eye size={14} /> Preview
              </button>
              <button disabled={!!busy} onClick={() => openFile(file, true)}
                className="flex items-center gap-1 hover:underline disabled:opacity-50">
                <Download size={14} /> Download
              </button>
              {proofIds.includes(file._id) ? (
                <span className="text-purple-700">Completion proof</span>
              ) : (
              <button disabled={!!busy} onClick={() => remove(file)}
                className="flex items-center gap-1 text-red-600 hover:underline disabled:opacity-50">
                <Trash2 size={14} /> Delete
              </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {preview && <Preview preview={preview} close={() => setPreview(null)} />}
    </section>
  );
}
