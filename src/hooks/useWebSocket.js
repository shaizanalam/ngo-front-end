import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '@/config/apiConfig';

const SOCKET_SERVER_URL = SOCKET_URL;

/**
 * useWebSocket — RescuePulse
 *
 * Establishes a Socket.io connection on mount and tears it down on unmount.
 * Listens for the "NEW_SOS_ALERT" event and forwards the payload to the
 * provided callback.
 *
 * The socket instance is stored in a ref so it survives re-renders without
 * re-triggering the effect, and without being part of React state.
 *
 * @param {(data: Object) => void} onMessage
 *   Callback fired whenever the server emits "NEW_SOS_ALERT".
 *   Receives the full alert payload from the server.
 *
 * @returns {{ socket: React.MutableRefObject<import('socket.io-client').Socket | null> }}
 *   Exposes the raw socket ref for callers that need to emit events back.
 *
 * Example:
 *   const { socket } = useWebSocket((alert) => {
 *     setToast(alert);
 *   });
 */
const useWebSocket = (onMessage) => {
  const socketRef = useRef(null);
  // Keep the callback in a ref so changes to it never restart the connection
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    // ── Connect ────────────────────────────────────────────────────────────
    const socket = io(SOCKET_SERVER_URL, {
      transports: ['websocket'],   // prefer WS, skip the XHR polling handshake
      reconnectionAttempts: 5,     // retry up to 5 times before giving up
      reconnectionDelay: 2000,     // wait 2 s between attempts
      withCredentials: true,       // send cookies / CORS credentials
    });

    socketRef.current = socket;

    // ── Lifecycle events ───────────────────────────────────────────────────
    socket.on('connect', () => {
      console.info('[RescuePulse WS] Connected — id:', socket.id);
    });

    socket.on('disconnect', (reason) => {
      console.info('[RescuePulse WS] Disconnected —', reason);
    });

    socket.on('connect_error', (err) => {
      console.error('[RescuePulse WS] Connection error —', err.message);
    });

    // ── Domain events ──────────────────────────────────────────────────────
    socket.on('NEW_SOS_ALERT', (data) => {
      if (typeof onMessageRef.current === 'function') {
        onMessageRef.current(data, 'NEW_SOS_ALERT');
      }
    });

    socket.on('RESCUE_ACCEPTED', (data) => {
      if (typeof onMessageRef.current === 'function') {
        onMessageRef.current(data, 'RESCUE_ACCEPTED');
      }
    });

    socket.on('RESCUE_RESOLVED', (data) => {
      if (typeof onMessageRef.current === 'function') {
        onMessageRef.current(data, 'RESCUE_RESOLVED');
      }
    });

    socket.on('NEW_VOLUNTEER_APPLICATION', (data) => {
      if (typeof onMessageRef.current === 'function') {
        onMessageRef.current(data, 'NEW_VOLUNTEER_APPLICATION');
      }
    });

    socket.on('VOLUNTEER_STATUS_UPDATED', (data) => {
      if (typeof onMessageRef.current === 'function') {
        onMessageRef.current(data, 'VOLUNTEER_STATUS_UPDATED');
      }
    });

    const paymentEvents = [
      'PAYMENT_SUCCESS',
      'PAYMENT_FAILED',
      'SUBSCRIPTION_ACTIVATED',
      'SUBSCRIPTION_RENEWED',
      'SUBSCRIPTION_CANCELLED',
      'SUBSCRIPTION_EXPIRING',
      'SUBSCRIPTION_EXPIRED',
      'REFUND_INITIATED',
      'REFUND_PROCESSED',
    ];
    paymentEvents.forEach((evt) => {
      socket.on(evt, (data) => {
        if (typeof onMessageRef.current === 'function') {
          onMessageRef.current(data, evt);
        }
      });
    });

    // ── Cleanup on unmount ─────────────────────────────────────────────────
    return () => {
      socket.off('NEW_SOS_ALERT');
      socket.off('RESCUE_ACCEPTED');
      socket.off('RESCUE_RESOLVED');
      socket.off('NEW_VOLUNTEER_APPLICATION');
      socket.off('VOLUNTEER_STATUS_UPDATED');
      paymentEvents.forEach((evt) => socket.off(evt));
      socket.disconnect();
      socketRef.current = null;
      console.info('[RescuePulse WS] Socket cleaned up.');
    };
  }, []); // empty deps — connect once, disconnect once

  return { socket: socketRef };
};

export default useWebSocket;

