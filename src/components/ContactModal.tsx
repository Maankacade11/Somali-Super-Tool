import React, { useState } from 'react';
import { Language } from '../types';
import { X, Mail, Send, Check, Lock } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

function generateSafeMessageId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `msg_${Date.now()}_${rand}`;
}

export const ContactModal: React.FC<Props> = ({ isOpen, onClose, language }) => {
  const isSo = language === 'so';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMessage = message.trim().slice(0, 2000);
    if (cleanMessage.length < 2) {
      setErrorMsg(
        isSo
          ? 'Fadlan qor fariin gaaban (ugu yaraan 2 xaraf).'
          : 'Please enter a valid message (at least 2 characters).'
      );
      return;
    }

    const cleanName = (name.trim() || (isSo ? 'Booqde' : 'Visitor')).slice(0, 80);
    const cleanEmail = email.trim().slice(0, 120);

    setSending(true);
    setErrorMsg(null);

    const messageId = generateSafeMessageId();
    const path = `contact_messages/${messageId}`;

    try {
      await setDoc(doc(db, 'contact_messages', messageId), {
        senderName: cleanName,
        senderEmail: cleanEmail,
        message: cleanMessage,
        appLanguage: language,
        isRead: false,
        createdAt: serverTimestamp(),
      });

      // Trigger server-side email forwarding without exposing recipient address to browser
      void fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: cleanName,
          senderEmail: cleanEmail,
          message: cleanMessage,
          appLanguage: language,
        }),
      }).catch(() => {
        // Firestore persistence already succeeded
      });

      setSubmitted(true);
      setName('');
      setEmail('');
      setMessage('');

      window.setTimeout(() => {
        setSubmitted(false);
        onClose();
      }, 2200);
    } catch (err) {
      setErrorMsg(
        isSo
          ? 'Dirista fariinta waa la joojiyay. Fadlan mar kale isku day.'
          : 'Unable to send your message right now. Please try again.'
      );
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // Logged via handleFirestoreError; keep modal responsive with inline error
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden text-slate-800">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#1E88E5]" />
            <h3 className="text-base font-bold text-[#0A2342]">
              {isSo ? 'Nala Soo Xiriir / Soo Jeedin' : 'Contact & Tool Feedback'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
            aria-label={isSo ? 'Xir' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
              <Check className="w-5 h-5 stroke-[2.5]" />
            </div>
            <h4 className="text-sm font-bold text-slate-900">
              {isSo ? 'Fariintaada si guul leh ayaa loo diray!' : 'Message Sent Successfully!'}
            </h4>
            <p className="text-xs text-slate-500">
              {isSo
                ? 'Waad ku mahadsan tahay soo jeedintaada Somali Super Toolkit.'
                : 'Thank you for helping make Somali Super Toolkit better for everyone.'}
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 text-xs">
            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded text-xs">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                {isSo ? 'Magacaaga' : 'Your Name'}
              </label>
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isSo ? 'Magaca' : 'Full name'}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E88E5]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                {isSo ? 'Email-kaaga (ikhtiyaari)' : 'Your Email (optional)'}
              </label>
              <input
                type="email"
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E88E5]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                {isSo ? 'Fariinta / Qalabka aad doonayso in lagu daro' : 'Message or Tool Suggestion'}
              </label>
              <textarea
                rows={4}
                required
                minLength={2}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  isSo
                    ? 'Qor waxa aad soo jeedinayso ama qalad aad aragtay...'
                    : 'Tell us what tools you need or any feedback...'
                }
                className="w-full p-3 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1E88E5]"
              />
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Lock className="w-3 h-3" />
                {isSo ? 'Fariin qarsoodi ah oo toos ah' : 'Private direct delivery'}
              </span>

              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E88E5] hover:bg-[#1976D2] disabled:opacity-60 rounded transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {sending
                  ? isSo
                    ? 'Diraya...'
                    : 'Sending...'
                  : isSo
                  ? 'Dir Fariinta'
                  : 'Send Message'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
