'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  LockKeyhole,
  ClipboardPaste,
  Copy,
  Check,
  AlertCircle,
  LoaderCircle,
  ChevronDown,
  ExternalLink,
  FileText,
  Link2,
  Code2,
  Trash2,
  Timer,
  Plus,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Intro } from '@/components/layout';
import {
  MAX_CONTENT_BYTES,
  MAX_CLIPS,
  payloadBytes,
  LANGUAGES,
  createSchema,
  codeSchema,
  type ApiFailure,
  type Kind,
  type Language,
  type Receipt,
  type ClipResult,
  type ClipItem,
} from '@/lib/contracts';
import { clipboardDeadline, copyText, dateLabel, post, RequestError } from '@/lib/client';
import { CodePreview } from './code-preview';

type Draft = { id: number; kind: Kind; content: string; language: Language; preview: boolean };
const newDraft = (id: number): Draft => ({
  id,
  kind: 'text',
  content: '',
  language: 'javascript',
  preview: false,
});
const KIND_LABEL: Record<Kind, string> = { text: 'Text', url: 'Link', code: 'Code' };
const isPast = (iso: string) => Date.now() >= Date.parse(iso);
const contentId = (index: number) => (index === 0 ? 'content' : `content-${index}`);
const STORAGE_RECEIPT_KEY = 'clipdock_active_receipt';
const STORAGE_ITEMS_KEY = 'clipdock_active_items';

export function TransferWorkspace({ mode }: { mode: 'send' | 'receive' }) {
  const [drafts, setDrafts] = useState<Draft[]>([newDraft(1)]),
    nextId = useRef(2);
  const [custom, setCustom] = useState(false),
    [customCode, setCustomCode] = useState(''),
    [ttl, setTtl] = useState(600),
    [oneTime, setOneTime] = useState(false);
  const [code, setCode] = useState(''),
    [receipt, setReceipt] = useState<Receipt | null>(null),
    // Kept in this tab's sessionStorage until the clipboard expires, is deleted or Send another.
    [sentItems, setSentItems] = useState<ClipItem[] | null>(null),
    [result, setResult] = useState<ClipResult | null>(null);
  const [pending, setPending] = useState(false),
    [error, setError] = useState<ApiFailure | null>(null),
    [notice, setNotice] = useState(''),
    [cooldown, setCooldown] = useState(0),
    [expired, setExpired] = useState(false),
    [manualCopy, setManualCopy] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [receiptState, setReceiptState] = useState<'ready' | 'deleted' | 'unavailable'>('ready');
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const busy = useRef(false),
    statusRef = useRef<HTMLDivElement>(null),
    errorRef = useRef<HTMLDivElement>(null);
  const items = drafts.map((d) => ({
    content: d.content,
    kind: d.kind,
    language: d.kind === 'code' ? d.language : null,
  }));
  const bytes = payloadBytes(items);
  const updateDraft = (id: number, patch: Partial<Draft>) =>
    setDrafts((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  function addDraft() {
    if (drafts.length >= MAX_CLIPS) return;
    clearFeedback();
    const id = nextId.current++;
    setDrafts((list) => [...list, newDraft(id)]);
    window.setTimeout(() => document.getElementById(contentId(drafts.length))?.focus(), 0);
  }
  function removeDraft(id: number) {
    if (drafts.length <= 1) return;
    clearFeedback();
    setDrafts((list) => list.filter((d) => d.id !== id));
  }
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const restore = () => {
      try {
        const stored = sessionStorage.getItem(STORAGE_RECEIPT_KEY);
        if (stored) {
          const parsed: Receipt = JSON.parse(stored);
          if (Date.now() < Date.parse(parsed.expiresAt)) {
            setReceipt(parsed);
            const storedItems = sessionStorage.getItem(STORAGE_ITEMS_KEY);
            if (storedItems) setSentItems(JSON.parse(storedItems) as ClipItem[]);
          } else {
            sessionStorage.removeItem(STORAGE_RECEIPT_KEY);
            sessionStorage.removeItem(STORAGE_ITEMS_KEY);
          }
        }
      } catch {
        // Ignore sessionStorage read errors
      }
    };
    const id = window.setTimeout(restore, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (receipt && receiptState === 'ready' && !expired) {
        sessionStorage.setItem(STORAGE_RECEIPT_KEY, JSON.stringify(receipt));
        if (sentItems) sessionStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(sentItems));
      } else if (receiptState !== 'ready' || expired) {
        sessionStorage.removeItem(STORAGE_RECEIPT_KEY);
        sessionStorage.removeItem(STORAGE_ITEMS_KEY);
      }
    } catch {
      // Ignore sessionStorage write errors
    }
  }, [receipt, sentItems, receiptState, expired]);

  useEffect(() => {
    if (!cooldown) return;
    const id = setTimeout(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);
  useEffect(() => {
    if (!receipt || receiptState !== 'ready' || expired) return;
    const check = () => {
      const seconds = Math.max(0, Math.ceil((Date.parse(receipt.expiresAt) - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) {
        setExpired(true);
        setDeleteConfirm(false);
        setManualCopy(null);
        setReceipt((current) => (current?.deleteToken ? { ...current, deleteToken: '' } : current));
      }
    };
    check();
    const id = setInterval(check, 1000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [receipt, receiptState, expired]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  useEffect(() => {
    if (result || receipt) statusRef.current?.focus();
  }, [result, receipt]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      setNotice('');
    }, 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  function displayError(e: unknown) {
    const failure =
      e instanceof RequestError
        ? e.failure
        : { code: 'SERVICE_UNAVAILABLE', message: 'Something went wrong. Please try again later.' };
    setError(failure);
    if (failure.retryAfter) setCooldown(failure.retryAfter);
  }
  function clearFeedback() {
    setNotice('');
    setError(null);
    setManualCopy(null);
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy.current || cooldown) return;
    clearFeedback();
    const body = {
      items,
      customCode: custom ? customCode : null,
      ttlSeconds: ttl,
      oneTime,
    };
    const check = createSchema.safeParse(body);
    if (bytes > MAX_CONTENT_BYTES) {
      setError({
        code: 'PAYLOAD_TOO_LARGE',
        message:
          drafts.length > 1
            ? 'These clipboards are too long together. Please shorten them before sending.'
            : 'This text is too long. Please shorten it before sending.',
        field: drafts.length > 1 ? 'items' : 'items.0.content',
      });
      return;
    }
    if (!check.success) {
      const issue = check.error.issues[0];
      setError({ code: 'VALIDATION_ERROR', message: issue.message, field: issue.path.join('.') });
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      setReceipt(await post<Receipt>('/api/clips', body));
      setSentItems(items);
    } catch (e) {
      displayError(e);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function receive(e: React.FormEvent) {
    e.preventDefault();
    if (busy.current || cooldown) return;
    clearFeedback();
    const check = codeSchema.safeParse(code);
    if (!check.success) {
      setError({ code: 'VALIDATION_ERROR', message: check.error.issues[0].message, field: 'code' });
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      setResult(await post<ClipResult>('/api/clips/retrieve', { code: check.data }));
    } catch (e) {
      displayError(e);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function copy(value: string, label: string) {
    setManualCopy(null);
    try {
      await copyText(value);
      setNotice(`${label} copied to clipboard.`);
    } catch {
      setManualCopy(value);
      setNotice('Copy did not work here. Select the text below and copy it yourself.');
    }
  }
  async function paste(index: number) {
    clearFeedback();
    try {
      if (!navigator.clipboard?.readText) throw new Error();
      const value = await clipboardDeadline(navigator.clipboard.readText());
      updateDraft(drafts[index].id, { content: value });
      setNotice('Pasted from your clipboard.');
    } catch {
      setNotice(
        'Paste did not work here. Click the text box and press Ctrl+V / ⌘V, or press and hold it on your phone to paste.',
      );
      document.getElementById(contentId(index))?.focus();
    }
  }
  async function removeClipboard() {
    if (!receipt?.deleteToken || expired || receiptState !== 'ready' || busy.current || cooldown)
      return;
    if (isPast(receipt.expiresAt)) return;
    busy.current = true;
    setPending(true);
    clearFeedback();
    try {
      await post<{ deleted: true }>('/api/clips/delete', { deleteToken: receipt.deleteToken });
      setReceiptState('deleted');
      setReceipt((current) => (current ? { ...current, deleteToken: '' } : current));
      setDeleteConfirm(false);
    } catch (error) {
      if (error instanceof RequestError && error.failure.code === 'CLIP_UNAVAILABLE') {
        setReceiptState('unavailable');
        setReceipt((current) => (current ? { ...current, deleteToken: '' } : current));
        setDeleteConfirm(false);
      } else displayError(error);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  function reset() {
    try {
      sessionStorage.removeItem(STORAGE_RECEIPT_KEY);
      sessionStorage.removeItem(STORAGE_ITEMS_KEY);
    } catch {
      // Ignore storage errors
    }
    setReceipt(null);
    setSentItems(null);
    setResult(null);
    setCode('');
    setExpired(false);
    setReceiptState('ready');
    setRemaining(null);
    setDeleteConfirm(false);
    clearFeedback();
    if (mode === 'send') {
      setDrafts([newDraft(nextId.current++)]);
      setCustom(false);
      setCustomCode('');
    }
  }
  const fieldError = (field: string) => error?.field === field;
  const receiptEnded = expired || receiptState !== 'ready';
  const receiptLocked = receiptEnded || pending || deleteConfirm;
  const countdown =
    remaining === null
      ? '--:--'
      : [
          ...(remaining >= 3600 ? [Math.floor(remaining / 3600)] : []),
          Math.floor(remaining / 60) % 60,
          remaining % 60,
        ]
          .map((value) => String(value).padStart(2, '0'))
          .join(':');
  const loading = <LoaderCircle size={18} className="spinner" aria-hidden />;
  return (
    <div className="transfer-page" id="clipboard">
      <Intro />
      <div className="workspace-grid">
        <section
          className="workspace card"
          aria-label={`${mode === 'send' ? 'Send' : 'Receive'} clipboard workspace`}
        >
          {!receipt && (
            <nav className="transfer-tabs" aria-label="Transfer direction">
              <Link
                className={mode === 'send' ? 'active' : ''}
                href="/send"
                aria-current={mode === 'send' ? 'page' : undefined}
              >
                Send
              </Link>
              <Link
                className={mode === 'receive' ? 'active' : ''}
                href="/receive"
                aria-current={mode === 'receive' ? 'page' : undefined}
              >
                Receive
              </Link>
            </nav>
          )}
          <div className="workspace-body">
            {error && (
              <div className="alert alert-error" role="alert" tabIndex={-1} ref={errorRef}>
                <AlertCircle size={20} aria-hidden />
                <div>
                  <strong>
                    {error.code === 'RATE_LIMITED'
                      ? 'Please wait a moment.'
                      : error.code === 'NETWORK_UNCERTAIN'
                        ? 'Connection interrupted.'
                        : error.code === 'SERVICE_UNAVAILABLE'
                          ? 'Please try again later.'
                          : 'Please check your details.'}
                  </strong>
                  <p>{error.message}</p>
                  {cooldown > 0 && <p>Try again in {cooldown} seconds.</p>}
                </div>
              </div>
            )}
            {notice && (
              <p className="notice" role="status">
                {notice}
              </p>
            )}
            {manualCopy !== null && (
              <label className="manual-copy">
                Select and copy
                <textarea readOnly value={manualCopy} onFocus={(e) => e.target.select()} rows={3} />
              </label>
            )}
            {receipt ? (
              <div className="receipt" ref={statusRef} tabIndex={-1}>
                <span className="badge">
                  <Check size={16} aria-hidden />
                  {receiptState === 'deleted'
                    ? 'Deleted'
                    : receiptState === 'unavailable'
                      ? 'Unavailable'
                      : expired
                        ? 'Expired'
                        : 'Ready to share'}
                </span>
                <h2>
                  {receiptState === 'deleted'
                    ? 'Clipboard deleted.'
                    : receiptState === 'unavailable'
                      ? 'Clipboard unavailable.'
                      : expired
                        ? 'This clipboard has expired.'
                        : 'Clipboard ready to share.'}
                </h2>
                <p>
                  {receiptState === 'deleted'
                    ? 'This clipboard can no longer be received. Copies already saved are not affected.'
                    : receiptState === 'unavailable'
                      ? 'Its time may have run out, or it may have been received once or deleted.'
                      : expired
                        ? 'This clipboard is no longer available.'
                        : 'Use this code on your other device.'}
                </p>
                <div className="access-code">
                  <span>Access code</span>
                  <strong>{receipt.code}</strong>
                </div>
                <Button disabled={receiptLocked} onClick={() => copy(receipt.code, 'Code')}>
                  <Copy size={17} aria-hidden />
                  Copy code
                </Button>
                {sentItems && (
                  <div className="sent-items" aria-label="What you sent">
                    {sentItems.map((item, index) => (
                      <div className="received-item" key={index}>
                        <p className="result-meta">
                          {sentItems.length > 1 && <strong>Clipboard {index + 1} · </strong>}
                          {item.kind === 'code'
                            ? `Code · ${LANGUAGES[item.language || 'plaintext']}`
                            : KIND_LABEL[item.kind]}
                        </p>
                        {item.kind === 'code' ? (
                          <CodePreview
                            content={item.content}
                            language={item.language || 'plaintext'}
                          />
                        ) : (
                          <pre className="received-content" tabIndex={0}>
                            {item.content}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className="receipt-meta">
                  <strong>
                    {receipt.oneTime ? 'Receive once' : 'Receive more than once'} ·{' '}
                    {(receipt.count ?? 1) > 1
                      ? `${receipt.count} clipboards`
                      : KIND_LABEL[receipt.kind]}
                  </strong>
                  <p>Expires {dateLabel(receipt.expiresAt)}</p>
                  {receiptState === 'ready' && (
                    <div className="receipt-countdown">
                      <Timer size={18} aria-hidden />
                      <span>Time left</span>
                      <span
                        className="countdown-value"
                        role="timer"
                        aria-label="Time left"
                        aria-live="off"
                      >
                        {expired ? '00:00' : countdown}
                      </span>
                    </div>
                  )}
                </div>
                {!receiptEnded && receipt.deleteToken && (
                  <div className="sender-controls">
                    <Button
                      ref={deleteTrigger}
                      variant="outline"
                      className="delete-clipboard"
                      disabled={pending || cooldown > 0}
                      aria-expanded={deleteConfirm}
                      aria-controls="delete-confirmation"
                      onClick={() => {
                        clearFeedback();
                        setDeleteConfirm(true);
                      }}
                    >
                      <Trash2 size={16} aria-hidden /> Delete clipboard
                    </Button>
                    <p className="helper">
                      Keep this page open if you want to delete the clipboard later. Reloading or
                      leaving may remove this option.
                    </p>
                    {deleteConfirm && (
                      <div
                        id="delete-confirmation"
                        className="delete-confirmation"
                        role="group"
                        aria-label="Delete clipboard confirmation"
                      >
                        <strong>Delete this clipboard?</strong>
                        <p>
                          People can no longer receive this clipboard after you delete it. Copies
                          someone already saved cannot be taken back.
                        </p>
                        <div className="receipt-actions">
                          <Button
                            autoFocus
                            variant="outline"
                            className="delete-clipboard"
                            disabled={pending || cooldown > 0}
                            onClick={removeClipboard}
                          >
                            {pending ? loading : <Trash2 size={16} aria-hidden />}
                            {pending
                              ? 'Deleting…'
                              : cooldown
                                ? `Wait ${cooldown}s`
                                : 'Delete clipboard'}
                          </Button>
                          <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => {
                              setDeleteConfirm(false);
                              clearFeedback();
                              deleteTrigger.current?.focus();
                            }}
                          >
                            Keep clipboard
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <Button variant="outline" disabled={pending} onClick={reset}>
                  Send another
                </Button>
              </div>
            ) : mode === 'send' ? (
              <form className="send-form" onSubmit={send} noValidate aria-busy={pending}>
                {drafts.map((draft, index) => {
                  const { id, kind, content, language, preview } = draft;
                  const tabId = (k: Kind) => `tab-${index}-${k}`;
                  const panelId = `content-panel-${index}`;
                  const metaId = `content-meta-${index}`;
                  const invalid =
                    fieldError(`items.${index}.content`) ||
                    fieldError('items') ||
                    bytes > MAX_CONTENT_BYTES;
                  return (
                    <div className="clip-block" key={id}>
                      {drafts.length > 1 && (
                        <div className="clip-block-head">
                          <strong>
                            Clipboard {index + 1} of {drafts.length}
                          </strong>
                          <Button
                            size="sm"
                            type="button"
                            variant="outline"
                            className="remove-clip"
                            disabled={pending}
                            onClick={() => removeDraft(id)}
                            aria-label={`Remove clipboard ${index + 1}`}
                          >
                            <X size={16} aria-hidden />
                            <span className="paste-label">Remove</span>
                          </Button>
                        </div>
                      )}
                      <div className="editor-toolbar">
                        <div className="kind-tabs" role="tablist" aria-label="Content type">
                          {(['text', 'url', 'code'] as const).map((k, i) => (
                            <button
                              key={k}
                              id={tabId(k)}
                              aria-controls={panelId}
                              type="button"
                              role="tab"
                              aria-selected={kind === k}
                              tabIndex={kind === k ? 0 : -1}
                              onClick={() => {
                                updateDraft(id, { kind: k, preview: false });
                                clearFeedback();
                              }}
                              onKeyDown={(e) => {
                                if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                                  e.preventDefault();
                                  const list = ['text', 'url', 'code'] as const;
                                  const next =
                                    e.key === 'Home'
                                      ? 0
                                      : e.key === 'End'
                                        ? 2
                                        : (i + (e.key === 'ArrowRight' ? 1 : 2)) % 3;
                                  updateDraft(id, { kind: list[next], preview: false });
                                  document.getElementById(tabId(list[next]))?.focus();
                                }
                              }}
                              className={kind === k ? 'selected' : ''}
                            >
                              {k === 'text' ? (
                                <FileText size={16} />
                              ) : k === 'url' ? (
                                <Link2 size={16} />
                              ) : (
                                <Code2 size={16} />
                              )}
                              <span>{KIND_LABEL[k]}</span>
                            </button>
                          ))}
                        </div>
                        <Button
                          size="sm"
                          type="button"
                          variant="outline"
                          onClick={() => paste(index)}
                          disabled={pending}
                          aria-label={
                            drafts.length > 1 ? `Paste into clipboard ${index + 1}` : 'Paste'
                          }
                        >
                          <ClipboardPaste size={16} aria-hidden />
                          <span className="paste-label">Paste</span>
                        </Button>
                      </div>
                      <div id={panelId} role="tabpanel" aria-labelledby={tabId(kind)}>
                        <div className="field-heading">
                          <label htmlFor={contentId(index)}>
                            {kind === 'text'
                              ? 'Clipboard content'
                              : kind === 'url'
                                ? 'Your link'
                                : 'Your code'}
                          </label>
                          {kind === 'code' && (
                            <button
                              className="text-button"
                              type="button"
                              onClick={() => updateDraft(id, { preview: !preview })}
                            >
                              {preview ? 'Edit code' : 'Preview code'}
                            </button>
                          )}
                        </div>
                        <textarea
                          id={contentId(index)}
                          className={kind === 'code' ? 'mono' : ''}
                          value={content}
                          onChange={(e) => updateDraft(id, { content: e.target.value })}
                          placeholder={
                            kind === 'text'
                              ? 'Paste a note, link, or idea here…'
                              : kind === 'url'
                                ? 'https://example.com/something-great'
                                : '// Continue your idea on another device'
                          }
                          disabled={pending}
                          aria-invalid={invalid}
                          aria-describedby={metaId}
                          spellCheck={kind === 'text'}
                          autoCapitalize={kind === 'text' ? 'sentences' : 'off'}
                          autoCorrect={kind === 'text' ? 'on' : 'off'}
                        />
                        {kind === 'code' && preview && (
                          <CodePreview content={content} language={language} />
                        )}
                        <div id={metaId} className="editor-meta">
                          {kind === 'code' ? (
                            <div className="language-field">
                              <label className="sr-only" htmlFor={`language-${index}`}>
                                Code language
                              </label>
                              <select
                                id={index === 0 ? 'language' : `language-${index}`}
                                value={language}
                                onChange={(e) =>
                                  updateDraft(id, { language: e.target.value as Language })
                                }
                                disabled={pending}
                              >
                                {Object.entries(LANGUAGES).map(([key, label]) => (
                                  <option key={key} value={key}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <span>{KIND_LABEL[kind]}</span>
                          )}
                          {index === drafts.length - 1 && (
                            <span className={bytes > MAX_CONTENT_BYTES ? 'danger' : ''}>
                              {Math.ceil((bytes / MAX_CONTENT_BYTES) * 100)}% of limit
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div className="clip-add-row">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addDraft}
                    disabled={pending || drafts.length >= MAX_CLIPS}
                  >
                    <Plus size={16} aria-hidden />
                    Add clipboard
                  </Button>
                  <span className="helper">
                    {drafts.length} of {MAX_CLIPS} · they share one code and one size limit
                  </span>
                </div>
                <div className="transfer-options">
                  <fieldset className="code-settings" disabled={pending}>
                    <legend>Access code</legend>
                    <div className="code-choice">
                      <button
                        type="button"
                        aria-pressed={!custom}
                        className={!custom ? 'selected' : ''}
                        onClick={() => setCustom(false)}
                      >
                        Automatic
                      </button>
                      <button
                        type="button"
                        aria-pressed={custom}
                        className={custom ? 'selected' : ''}
                        onClick={() => setCustom(true)}
                      >
                        Custom
                      </button>
                    </div>
                  </fieldset>
                  <div className="code-details">
                    {custom && (
                      <>
                        <label className="sr-only" htmlFor="custom-code">
                          Custom access code
                        </label>
                        <input
                          id="custom-code"
                          className="mono"
                          placeholder="YOUR-CODE"
                          autoCapitalize="characters"
                          autoComplete="off"
                          spellCheck={false}
                          value={customCode}
                          disabled={pending}
                          onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                          maxLength={32}
                          aria-invalid={fieldError('customCode')}
                          aria-describedby="code-help"
                        />
                      </>
                    )}
                    <p id="code-help" className="helper">
                      {custom
                        ? 'Use 8–32 letters, numbers, or dashes (-). Pick a code others cannot easily guess.'
                        : 'We will create a code when you send.'}
                    </p>
                  </div>
                  <div className="settings-row">
                    <div className="expiry-field">
                      <label htmlFor="expiry">Expires in</label>
                      <div className="select-wrap">
                        <select
                          id="expiry"
                          value={ttl}
                          onChange={(e) => setTtl(Number(e.target.value))}
                          disabled={pending}
                        >
                          <option value={600}>10 minutes</option>
                          <option value={1800}>30 minutes</option>
                          <option value={3600}>1 hour</option>
                        </select>
                        <ChevronDown size={16} aria-hidden />
                      </div>
                    </div>
                    <div className="one-time-field">
                      <Switch
                        id="one-time"
                        checked={oneTime}
                        onCheckedChange={setOneTime}
                        disabled={pending}
                        aria-describedby="one-time-help"
                      />
                      <div className="one-time-copy">
                        <label htmlFor="one-time">Receive once</label>
                        <p id="one-time-help" className="helper">
                          {oneTime
                            ? 'Can be received once. The recipient can still save a copy.'
                            : 'Can be received again until the time runs out.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="primary-action">
                  <Button className="full-width" type="submit" disabled={pending || cooldown > 0}>
                    {pending ? loading : null}
                    {pending ? 'Sending…' : cooldown ? `Wait ${cooldown}s` : 'Send clipboard'}
                  </Button>
                </div>
              </form>
            ) : result ? (
              <div className="received" ref={statusRef} tabIndex={-1}>
                <span className="badge">
                  <Check size={16} />
                  Received
                </span>
                <h2>Clipboard received.</h2>
                <p className="result-meta">
                  {result.items.length > 1 ? `${result.items.length} clipboards` : 'One clipboard'}{' '}
                  · {result.oneTime ? 'Receive once' : 'Receive more than once'}
                </p>
                {result.items.map((item, index) => (
                  <div className="received-item" key={index}>
                    {result.items.length > 1 && (
                      <p className="result-meta">
                        <strong>Clipboard {index + 1}</strong> ·{' '}
                        {item.kind === 'code'
                          ? `Code · ${LANGUAGES[item.language || 'plaintext']}`
                          : KIND_LABEL[item.kind]}
                      </p>
                    )}
                    {result.items.length === 1 && (
                      <p className="result-meta">
                        {item.kind === 'code'
                          ? `Code · ${LANGUAGES[item.language || 'plaintext']}`
                          : KIND_LABEL[item.kind]}
                      </p>
                    )}
                    {item.kind === 'code' ? (
                      <CodePreview content={item.content} language={item.language || 'plaintext'} />
                    ) : (
                      <pre className="received-content" tabIndex={0}>
                        {item.content}
                      </pre>
                    )}
                    <Button
                      className="full-width"
                      onClick={() =>
                        copy(
                          item.content,
                          result.items.length > 1 ? `Clipboard ${index + 1}` : 'Content',
                        )
                      }
                    >
                      <Copy size={17} />
                      {result.items.length > 1 ? `Copy clipboard ${index + 1}` : 'Copy content'}
                    </Button>
                    {item.kind === 'url' && (
                      <Button variant="sky" className="full-width" asChild>
                        <a href={item.content} target="_blank" rel="noopener noreferrer">
                          <ExternalLink size={17} />
                          Open link
                        </a>
                      </Button>
                    )}
                  </div>
                ))}
                <p className="retention-note">
                  {result.oneTime
                    ? 'This clipboard cannot be received again. Copy what you need before closing this page.'
                    : `Expires ${dateLabel(result.expiresAt)}. Copy this result before leaving the page.`}
                </p>
                <Button variant="outline" className="full-width" onClick={reset}>
                  Receive another
                </Button>
              </div>
            ) : (
              <form className="receive-form" onSubmit={receive} noValidate aria-busy={pending}>
                <h2>Receive clipboard.</h2>
                <p>Enter the code from the sending device.</p>
                <label htmlFor="receive-code">Access code</label>
                <input
                  id="receive-code"
                  className="receive-code mono"
                  value={code}
                  maxLength={32}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="ENTER-YOUR-CODE"
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={pending}
                  aria-invalid={fieldError('code')}
                  aria-describedby="receive-warning"
                />
                <div className="retrieval-warning" id="receive-warning">
                  <LockKeyhole size={22} aria-hidden />
                  <div>
                    <strong>Ready to receive?</strong>
                    <p>
                      This clipboard may be received only once. If the connection drops, it may be
                      lost before you see it.
                    </p>
                  </div>
                </div>
                <Button type="submit" className="full-width" disabled={pending || cooldown > 0}>
                  {pending ? loading : null}
                  {pending ? 'Receiving…' : cooldown ? `Wait ${cooldown}s` : 'Receive clipboard'}
                </Button>
              </form>
            )}
          </div>
        </section>
        <aside className="helper-panel card">
          <h2>
            From one device
            <br />
            to another.
          </h2>
          <p>Paste, share the code, then receive.</p>
          <div className="helper-artwork">
            <Image src="/assets/kiri.png" fill sizes="320px" alt="" />
          </div>
        </aside>
      </div>
    </div>
  );
}
