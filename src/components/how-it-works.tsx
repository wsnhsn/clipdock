import { ClipboardPaste, KeyRound, Laptop, ChevronDown } from 'lucide-react';

const steps = [
  {
    title: 'Write or paste.',
    icon: ClipboardPaste,
    label: 'On your first device',
    description:
      'Choose Text, Link, or Code and paste what you want to send. Select Add clipboard to put up to 5 under the same code. Choose how long it stays available and whether it can be received only once.',
    detail: 'Text, links & code',
    tone: 'yellow',
  },
  {
    title: 'Copy the code.',
    icon: KeyRound,
    label: 'Before you switch devices',
    description:
      'Select Send clipboard. Once it is saved, select Copy code and enter the access code on your other device.',
    detail: 'An access code',
    tone: 'sky',
  },
  {
    title: 'Pick up where you left off.',
    icon: Laptop,
    label: 'On your other device',
    description:
      'Enter the code and select Receive clipboard. Every clipboard under the code appears together. Copy your content before closing the tab.',
    detail: 'Receive, then copy',
    tone: 'white',
  },
];

const questions = [
  {
    title: 'What does Receive once mean?',
    answer:
      'Only the first person to select Receive clipboard can receive it, and they get every clipboard under the code. They can still save a copy. If the connection drops during this step, the content may be lost even if it did not appear on screen. ClipDock will not try again on its own.',
  },
  {
    title: 'How long is my clipboard available?',
    answer:
      'Choose 10 minutes, 30 minutes, or 1 hour before sending. New clipboards start with 10 minutes and Receive once turned off. When the time runs out, the clipboard can no longer be received.',
  },
  {
    title: 'Why is Paste unavailable?',
    answer:
      'Your browser may not allow the Paste button to read what you copied. Click the text box and press Ctrl+V / ⌘V, or press and hold it on your phone and choose Paste. Your browser may also need permission to paste.',
  },
  {
    title: 'Can I delete something I sent?',
    answer:
      'Yes, while it is still available. Keep the page open after sending, choose Delete clipboard, and confirm. Reloading or leaving may remove this option. Deleting cannot take back copies someone already received. The timer uses the time on your device and does not tell you whether someone has already received the clipboard.',
  },
  {
    title: 'Do I need an account? Can I send files?',
    answer:
      'No account is needed. You can send text, links, and code. The meter below the text box shows how much of the size limit you have used. All clipboards under one code share that limit. You cannot send files or images, and ClipDock does not keep a clipboard history.',
  },
];

export function HowItWorksSection() {
  return (
    <div className="how-page embedded-guide guide-top" id="how-it-works">
      <section className="how-hero" aria-labelledby="how-title">
        <div>
          <p className="how-eyebrow">One code. Two devices.</p>
          <h2 id="how-title">How it works.</h2>
          <p>From your clipboard to your next device, in three easy steps.</p>
        </div>
      </section>

      <section className="how-steps" aria-label="How to move your clipboard">
        {steps.map(({ title, icon: Icon, label, description, detail, tone }) => (
          <article className="how-step card" key={title}>
            <div className="how-step-heading">
              <span className={`how-step-icon how-step-icon-${tone}`}>
                <Icon size={22} aria-hidden />
              </span>
              <div>
                <p className="how-step-label">{label}</p>
                <h3>{title}</h3>
              </div>
            </div>
            <p className="how-step-description">{description}</p>
            <span className="how-step-detail">{detail}</span>
          </article>
        ))}
      </section>
    </div>
  );
}

export function GoodToKnowSection() {
  return (
    <div className="how-page embedded-guide guide-bottom" id="good-to-know">
      <section className="how-faq card" aria-labelledby="faq-title">
        <div className="how-faq-heading">
          <h3 id="faq-title">Good to know.</h3>
          <span>A few details before you send.</span>
        </div>
        <div className="how-faq-grid">
          {questions.map(({ title, answer }) => (
            <details className="how-question" key={title}>
              <summary>
                <span>{title}</span>
                <ChevronDown size={18} aria-hidden />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
