"use client";

import { useState } from "react";

export function SettingsPanel({ storage }: { storage: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function cleanup() {
    setBusy(true);
    try {
      const response = await fetch("/api/cron/cleanup", { method: "POST" });
      if (!response.ok) throw new Error();
      const { removedFiles, removedLinks } = await response.json();
      setMessage(`Removed ${removedFiles} expired file(s) and ${removedLinks} link(s).`);
    } catch {
      setMessage("Cleanup failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel max-w-xl space-y-4 rounded-[2rem] p-6">
      <h2 className="text-xl font-semibold">{storage}</h2>
      <p>Expired files are blocked immediately. Run cleanup to reclaim their storage.</p>
      <button type="button" className="button-primary px-4 py-3" disabled={busy} onClick={cleanup}>
        {busy ? "Cleaning up..." : "Clean up expired files"}
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
