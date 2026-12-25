import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2, PhoneOff, Video, X } from 'lucide-react';
import { MeetingRecord, UserProfile } from '../types';
import { JITSI_DOMAIN, PERMANENT_MEETING_ROOM_ID } from '../utils/constants';
import { callGetJitsiToken, callRecordAttendance } from '../services/meetingService';
import { modalBackdrop, modalPanel } from '../animations/variants';

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => {
      executeCommand: (cmd: string, ...args: unknown[]) => void;
      addEventListener: (event: string, listener: (...args: unknown[]) => void) => void;
      dispose: () => void;
    };
  }
}

interface JitsiRoomModalProps {
  meeting: MeetingRecord | null;
  currentUser: UserProfile;
  onClose: () => void;
  onRequestEndForEveryone: (meeting: MeetingRecord) => void;
}

function loadJitsiScript(domain: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.JitsiMeetExternalAPI) {
      resolve();
      return;
    }
    const existing = document.querySelector(`script[data-jitsi-domain="${domain}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Jitsi Meet API.')));
      return;
    }
    const script = document.createElement('script');
    script.src = `https://${domain}/external_api.js`;
    script.async = true;
    script.setAttribute('data-jitsi-domain', domain);
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Unable to load Jitsi script from ${domain}.`));
    document.head.appendChild(script);
  });
}

export const JitsiRoomModal: React.FC<JitsiRoomModalProps> = ({
  meeting,
  currentUser,
  onClose,
  onRequestEndForEveryone,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<{
    executeCommand: (cmd: string, ...args: unknown[]) => void;
    addEventListener: (event: string, listener: (...args: unknown[]) => void) => void;
    dispose: () => void;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [jwtActive, setJwtActive] = useState(false);

  useEffect(() => {
    if (!meeting) return;
    let cancelled = false;
    let joinedRecorded = false;

    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        await loadJitsiScript(JITSI_DOMAIN);
        if (cancelled || !containerRef.current || !window.JitsiMeetExternalAPI) return;

        // Fetch optional JaaS moderator JWT from backend for true global endConference support
        const tokenResp = await callGetJitsiToken();
        if (cancelled) return;
        setJwtActive(tokenResp.configured && Boolean(tokenResp.token));

        const roomName = tokenResp.roomName || meeting.roomId || PERMANENT_MEETING_ROOM_ID;
        const options: Record<string, unknown> = {
          roomName,
          parentNode: containerRef.current,
          width: '100%',
          height: '100%',
          userInfo: {
            displayName: `${currentUser.displayName} (@${currentUser.username})`,
            email: currentUser.email || undefined,
          },
          configOverwrite: {
            prejoinPageEnabled: false,
            startWithAudioMuted: false,
            startWithVideoMuted: false,
            disableDeepLinking: true,
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
          },
        };
        if (tokenResp.token) {
          options.jwt = tokenResp.token;
        }

        const api = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, options);
        apiRef.current = api;

        // Track REAL Jitsi participant events (never button click alone!)
        api.addEventListener('videoConferenceJoined', () => {
          joinedRecorded = true;
          callRecordAttendance(meeting.meetingId, 'join');
        });

        api.addEventListener('videoConferenceLeft', () => {
          if (joinedRecorded) {
            callRecordAttendance(meeting.meetingId, 'leave');
            joinedRecorded = false;
          }
          onClose();
        });

        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError((err as Error).message || 'Unable to start Jitsi video room.');
          setLoading(false);
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      if (joinedRecorded && meeting) {
        callRecordAttendance(meeting.meetingId, 'leave');
      }
      if (apiRef.current) {
        apiRef.current.dispose();
        apiRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meeting?.meetingId]);

  const handleGlobalEndClick = () => {
    if (!meeting) return;
    if (apiRef.current && jwtActive) {
      try {
        apiRef.current.executeCommand('endConference');
      } catch {
        // Backend status update still executes
      }
    }
    onRequestEndForEveryone(meeting);
  };

  return createPortal(
    <AnimatePresence>
      {meeting && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-2 sm:p-4">
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute inset-0 bg-[#211732]/80 backdrop-blur-md"
          />
          <motion.div
            variants={modalPanel}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative z-10 flex h-[95vh] w-full max-w-[96vw] flex-col overflow-hidden rounded-2xl border border-white/80 bg-[#fffdf9] shadow-2xl"
          >
            {/* Room Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 bg-[#fffaf4] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  LIVE
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-[#241b35]">{meeting.title}</h2>
                  <p className="text-[11px] text-[#6d5f80]">
                    Shared Room: {meeting.roomId} ({JITSI_DOMAIN})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleGlobalEndClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-rose-500"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  End Meeting for Everyone
                </button>
                <button
                  onClick={onClose}
                  className="rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#3f3354] hover:bg-violet-50"
                  title="Leave view (keeps meeting live)"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!jwtActive && !loading && !error && (
              <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  Running on <strong>{JITSI_DOMAIN}</strong> without a JaaS moderator JWT. Global <code className="font-mono">endConference</code> termination requires Jitsi as a Service (8x8.vc) or self-hosted Jitsi secrets (<code className="font-mono">JAAS_APP_ID</code>, <code className="font-mono">JAAS_KEY_ID</code>, <code className="font-mono">JAAS_PRIVATE_KEY</code>).
                </span>
              </div>
            )}

            {/* Video Container */}
            <div className="relative flex-1 bg-[#1b142c]">
              {loading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                  <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
                  <p className="text-xs">Connecting to Jitsi Meet room...</p>
                </div>
              )}
              {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
                  <Video className="h-9 w-9 text-rose-300" />
                  <p className="text-sm font-semibold">{error}</p>
                  <a
                    href={meeting.permanentMeetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary text-xs"
                  >
                    Open Permanent Room in New Tab
                  </a>
                </div>
              )}
              <div ref={containerRef} className="h-full w-full" />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
