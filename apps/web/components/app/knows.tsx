"use client";

import { FACTS_MAX, PHOTOS_MAX, TONES, TONE_NAME, factSchema, savedTags, showTags, tagsSchema, voiceSchema, websiteSchema, type Tone, type Workspace } from "@10rota/shared";
import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button, Input, Picks, Shot, useTalk } from "@/components/ui";
import { forPosts } from "@/lib/small-photo";
import { useForm } from "@/lib/use-form";
import { useHere } from "@/lib/workspace";
import { Problem } from "./gate";
import { useDo } from "./use-do";

const TONE_CHOICES = TONES.map((t) => ({ value: t, label: TONE_NAME[t] }));
type Read = { said: string; facts: string[] };

/** Everything the staff may use when they write. Nothing here is used before the owner has seen it. */
export function Knows({ ws }: { ws: Workspace }) {
  // Kept up here, because saving the website draws its box again.
  const [read, setRead] = useState<Read | null>(null);
  return (
    <div className="cols even">
      <div className="stack">
        <Site key={ws.business.website} ws={ws} onRead={setRead} />
        {read && <Found key={read.facts.join()} read={read} onDone={() => setRead(null)} />}
        <Facts ws={ws} />
      </div>
      <div className="stack soft">
        <Photos ws={ws} />
        <Voice key={ws.knows.tone + ws.knows.never} tone={ws.knows.tone} never={ws.knows.never} staff={ws.social.name} />
        <Tags key={showTags(savedTags(ws))} first={showTags(savedTags(ws))} />
      </div>
    </div>
  );
}

function Site({ ws, onRead }: { ws: Workspace; onRead: (read: Read | null) => void }) {
  const id = useId();
  const run = useDo();
  const { write } = useHere();
  const [site, setSite] = useState(ws.business.website.replace(/^https?:\/\//, ""));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const name = ws.social.name;
  return (
    <form
      className="card stack"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const ok = websiteSchema.safeParse(site);
        if (!ok.success) return setError(ok.error.issues[0]?.message ?? "Check the website");
        if (!ok.data && ws.writing) return setError("Enter your website first");
        setBusy(true);
        setError("");
        onRead(null);
        // When nobody can read it, it is still worth keeping.
        if (!ws.writing) await run({ type: "website", website: site });
        else {
          const got = await write({ type: "site", website: site });
          if (got.ok) onRead(got);
          else setError(got.error);
        }
        setBusy(false);
      }}
    >
      <div className="field">
        <label htmlFor={id}>Your website</label>
        <div className="tell-box">
          <input
            id={id}
            placeholder="yourbusiness.com"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            maxLength={200}
            value={site}
            aria-invalid={!!error}
            aria-describedby={`${id}-h`}
            onChange={(e) => {
              setSite(e.target.value);
              setError("");
            }}
          />
          <Button type="submit" look="go" busy={busy}>
            {ws.writing ? "Read it" : "Save"}
          </Button>
        </div>
        <p className={error ? "err" : "small soft-text"} id={`${id}-h`} role="status">
          {error || (!ws.writing ? "Leave it empty if you don’t have one." : busy ? `${name} is reading it. This can take half a minute.` : `${name} reads it and lists what’s useful. You check it before it’s used.`)}
        </p>
      </div>
    </form>
  );
}

/** What the website said. Everything starts ticked, and nothing is kept until the owner says so. */
function Found({ read, onDone }: { read: Read; onDone: () => void }) {
  const run = useDo();
  const [keep, setKeep] = useState(read.facts);
  if (!read.facts.length)
    return (
      <p className="note" role="status">
        {read.said}
      </p>
    );
  return (
    <section className="card stack" role="status">
      <h2>From your website</h2>
      <p className="soft-text">{read.said}</p>
      <div className="found-facts">
        {read.facts.map((f) => (
          <label key={f} className="check">
            <input type="checkbox" checked={keep.includes(f)} onChange={(e) => setKeep(e.target.checked ? [...keep, f] : keep.filter((k) => k !== f))} />
            <span>{f}</span>
          </label>
        ))}
      </div>
      <div className="acts pair">
        <Button look="go" disabled={!keep.length} onClick={async () => (await run({ type: "facts.add", facts: keep })) && onDone()}>
          {keep.length === 1 ? "Keep 1 fact" : `Keep ${keep.length} facts`}
        </Button>
        <Button onClick={onDone}>Keep none</Button>
      </div>
    </section>
  );
}

function Facts({ ws }: { ws: Workspace }) {
  const id = useId();
  const run = useDo();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { facts } = ws.knows;
  return (
    <section className="card" id="facts">
      <div className="over">
        <h2>Facts {ws.social.name} can use</h2>
        <span className="soft-text small">
          {facts.length} of {FACTS_MAX}
        </span>
      </div>
      {facts.length ? (
        <ul className="known">
          {facts.map((f) => (
            <li key={f.id}>
              <span>{f.text}</span>
              <Button look="bare" className="icon" aria-label={`Remove: ${f.text}`} onClick={() => run({ type: "facts.remove", id: f.id }, { type: "facts.add", facts: [f.text] })}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="soft-text">Prices, delivery, opening hours. {ws.social.name} never guesses them, so a post leaves them out until you add them.</p>
      )}
      <form
        className="field fact-new"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const ok = factSchema.safeParse(text);
          if (!ok.success) return setError(ok.error.issues[0]?.message ?? "Check the fact");
          setBusy(true);
          if (await run({ type: "facts.add", facts: [ok.data] })) setText("");
          setBusy(false);
        }}
      >
        <div className="tell-box">
          <input
            aria-label="Add a fact"
            placeholder="We open at 9 on weekdays"
            maxLength={160}
            value={text}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-e` : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
          <Button type="submit" busy={busy}>
            <Plus />
            Add
          </Button>
        </div>
        {error && (
          <p className="err" id={`${id}-e`}>
            {error}
          </p>
        )}
      </form>
    </section>
  );
}

function Photos({ ws }: { ws: Workspace }) {
  const picker = useRef<HTMLInputElement>(null);
  const { photo } = useHere();
  const { confirm, toast } = useTalk();
  const [adding, setAdding] = useState(0);
  const [error, setError] = useState("");
  const room = PHOTOS_MAX - ws.photos.length;

  const add = async (files: File[]) => {
    const chosen = files.slice(0, room);
    const problems = new Set(files.length > room ? [`You can keep ${PHOTOS_MAX} photos, so some were left out.`] : []);
    setError("");
    setAdding(chosen.length);
    let done = 0;
    // One at a time, so a slow phone connection isn't asked to carry them all together.
    for (const file of chosen) {
      const small = await forPosts(file);
      const got = small ? await photo({ add: small }) : { ok: false as const, error: `We couldn’t open ${file.name}. Try a JPG or PNG.` };
      if (got.ok) done++;
      else problems.add(got.error);
      setAdding((n) => n - 1);
    }
    setError([...problems].join(" "));
    if (done) toast(done === 1 ? "Photo added." : `${done} photos added.`);
  };

  return (
    <section className="card stack">
      <div className="over flat">
        <h2>Your photos</h2>
        <span className="soft-text small">
          {ws.photos.length} of {PHOTOS_MAX}
        </span>
      </div>
      <div className="shots">
        {!ws.demo && room > 0 && (
          <button type="button" className="add" disabled={adding > 0} onClick={() => picker.current?.click()}>
            <Plus />
            Add
          </button>
        )}
        {Array.from({ length: adding }, (_, i) => (
          <span key={i} className="sk" />
        ))}
        {ws.photos.map((p, i) => (
          <span key={p.id} className="own">
            <Shot src={p.src} alt={p.about || `Photo ${i + 1}`} width={240} height={240} />
            <button
              type="button"
              aria-label={`Remove: ${p.about || `photo ${i + 1}`}`}
              onClick={async () => {
                if (!(await confirm({ title: "Remove this photo?", text: "Posts already using it keep it.", yes: "Remove" }))) return;
                const got = await photo({ remove: p.id });
                toast(got.ok ? got.said : got.error);
              }}
            >
              <X />
            </button>
          </span>
        ))}
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Add photos"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void add(files);
        }}
      />
      {error && <Problem>{error}</Problem>}
      <p className="small soft-text">{ws.demo ? "The sample shop has its own photos. Yours go here when you start free." : `${ws.social.name} picks the best one and writes about what’s in it.`}</p>
    </section>
  );
}

function Voice({ tone, never, staff }: { tone: Tone; never: string; staff: string }) {
  const { send } = useHere();
  const { toast } = useTalk();
  const f = useForm(voiceSchema, { tone, never }, async (voice) => {
    const got = await send({ type: "voice", ...voice });
    if (!got.ok) return { ...got, status: 400 };
    toast(got.said);
    return { ok: true, data: null };
  });
  return (
    <form className="card stack" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Picks label="How should you sound?" options={TONE_CHOICES} value={[f.form.tone]} error={f.errors.tone} onChange={([t]) => t && f.set("tone", t)} />
      <Input label="Never say" placeholder="cheap, best in town" maxLength={200} hint={`Words ${staff} won’t use. Put a comma between them.`} {...f.text("never")} />
      <Button type="submit" look="go" busy={f.busy}>
        Save
      </Button>
    </form>
  );
}

function Tags({ first }: { first: string }) {
  const { send } = useHere();
  const { toast } = useTalk();
  const f = useForm(tagsSchema, { tags: first }, async (tags) => {
    const got = await send({ type: "tags", ...tags });
    if (!got.ok) return { ...got, status: 400 };
    toast(got.said);
    return { ok: true, data: null };
  });
  return (
    <form className="card stack" id="hashtags" {...f.props}>
      {f.problem && <Problem>{f.problem}</Problem>}
      <Input label="Your hashtags" placeholder="#YourBusiness #Lagos" autoCapitalize="none" maxLength={200} hint="Up to 5. They go on every new post, and on the ones waiting for you." {...f.text("tags")} />
      <Button type="submit" look="go" busy={f.busy}>
        Save
      </Button>
    </form>
  );
}
