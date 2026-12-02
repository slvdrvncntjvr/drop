import { notFound, redirect } from "next/navigation";
import { getAuthSession } from "@/auth";
import { findShare, readBoard } from "@/lib/board";
import { formatBytes, formatDateTime } from "@/lib/utils";

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await getAuthSession())?.user?.id) redirect(`/login?from=/s/${encodeURIComponent(token)}`);
  const match = findShare(await readBoard(), token);
  if (!match) notFound();
  const { file, share } = match;
  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center px-4">
      <section className="panel w-full space-y-4 rounded-[2rem] p-6">
        <h1 className="hero-title break-all text-3xl font-semibold">{file.originalName}</h1>
        <p>{formatBytes(file.sizeBytes)} · From {file.uploadedByDevice}</p>
        <p>Link expires {formatDateTime(share.expiresAt)}.</p>
        {share.maxAccessCount && <p>{share.maxAccessCount - share.accessCount} download(s) remaining on this link.</p>}
        <form action={`/api/share-links/${token}`} method="post">
          <button className="button-primary px-4 py-3" type="submit">Download file</button>
        </form>
      </section>
    </main>
  );
}
