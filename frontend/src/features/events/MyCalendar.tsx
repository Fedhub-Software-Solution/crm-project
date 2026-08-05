import { useMemo, useState } from 'react';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import EventDetail from './EventDetail';
import EventForm from './EventForm';
import { useGetEventsQuery } from '../../shared/api/api';
import type { CrmEvent } from '../../shared/types';

type CalView = 'month' | 'week' | 'day' | 'list';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function startOfWeek(d: Date) {
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return startOfDay(addDays(d, diff));
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function monthGrid(anchor: Date) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = startOfWeek(first);
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

function weekDays(anchor: Date) {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

function eventsOnDay(events: CrmEvent[], day: Date) {
  return events.filter((e) => {
    const s = startOfDay(new Date(e.starts_at));
    const end = startOfDay(new Date(e.ends_at));
    const cur = startOfDay(day);
    return cur >= s && cur <= end;
  });
}

type Drawer = { mode: 'detail'; id: number } | { mode: 'edit'; id: number } | null;

export default function MyCalendar() {
  const [view, setView] = useState<CalView>('month');
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [typeFilter, setTypeFilter] = useState('all');
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [toast, setToast] = useState('');

  const range = useMemo(() => {
    if (view === 'day') {
      const from = startOfDay(cursor);
      return { from: from.toISOString(), to: addDays(from, 1).toISOString() };
    }
    if (view === 'week') {
      const from = startOfWeek(cursor);
      return { from: from.toISOString(), to: addDays(from, 7).toISOString() };
    }
    if (view === 'list') {
      const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      return { from: from.toISOString(), to: to.toISOString() };
    }
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const gridStart = startOfWeek(first);
    return { from: gridStart.toISOString(), to: addDays(gridStart, 42).toISOString() };
  }, [cursor, view]);

  const queryArgs = useMemo(
    () => ({
      mine: true as const,
      from: range.from,
      to: range.to,
      status: typeFilter === 'all' ? undefined : typeFilter,
    }),
    [range.from, range.to, typeFilter]
  );

  const { data: events = [], isLoading, isFetching } = useGetEventsQuery(queryArgs);

  const title = useMemo(() => {
    if (view === 'day') {
      return cursor.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (view === 'week') {
      const start = startOfWeek(cursor);
      const end = addDays(start, 6);
      return `${start.getDate()} ${MONTHS[start.getMonth()].slice(0, 3)} – ${end.getDate()} ${MONTHS[end.getMonth()].slice(0, 3)} ${end.getFullYear()}`;
    }
    return `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`;
  }, [cursor, view]);

  const goPrev = () => {
    if (view === 'day') setCursor((c) => addDays(c, -1));
    else if (view === 'week') setCursor((c) => addDays(c, -7));
    else setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1));
  };

  const goNext = () => {
    if (view === 'day') setCursor((c) => addDays(c, 1));
    else if (view === 'week') setCursor((c) => addDays(c, 7));
    else setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1));
  };

  const renderEventChip = (ev: CrmEvent) => {
    const color = ev.label_color || '#22c55e';
    return (
      <button
        key={ev.id}
        type="button"
        className="ws-cal-event my-cal-event"
        style={{ background: color, borderColor: color }}
        title={`${ev.name} • ${ev.status}`}
        onClick={(e) => {
          e.stopPropagation();
          setDrawer({ mode: 'detail', id: ev.id });
        }}
      >
        <span className="ws-cal-event-text">
          {fmtTime(ev.starts_at)} {ev.name}
        </span>
      </button>
    );
  };

  const days = view === 'week' ? weekDays(cursor) : view === 'day' ? [cursor] : monthGrid(cursor);
  const maxChips = view === 'month' ? 3 : 12;

  return (
    <>
      <Header title="My Calendar" breadcrumb="My Calendar" />
      <div className="page-body events-page my-calendar-page">
        <div className="ws-events-filters">
          <label className="ws-filter">
            <span>Type</span>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </label>
        </div>

        <div className="ws-cal-card">
          <div className="ws-cal-toolbar">
            <div className="ws-cal-nav">
              <button type="button" className="ws-cal-nav-btn" onClick={goPrev} aria-label="Previous">‹</button>
              <button type="button" className="ws-cal-nav-btn" onClick={goNext} aria-label="Next">›</button>
              <button type="button" className="ws-cal-today" onClick={() => setCursor(startOfDay(new Date()))}>
                today
              </button>
            </div>
            <div className="ws-cal-title">{title}</div>
            <div className="ws-cal-views">
              {(['month', 'week', 'day', 'list'] as CalView[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={view === v ? 'active' : ''}
                  onClick={() => setView(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          {(isLoading || isFetching) && <div className="ws-cal-loading">Loading your events…</div>}

          {view === 'list' ? (
            <div className="ws-cal-list">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>When</th>
                    <th>Where</th>
                    <th>Client</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {events.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="ws-cal-empty">No events found for you.</td>
                    </tr>
                  ) : (
                    events.map((ev) => (
                      <tr key={ev.id}>
                        <td>
                          <button
                            type="button"
                            className="ws-cal-link"
                            onClick={() => setDrawer({ mode: 'detail', id: ev.id })}
                          >
                            <span className="ws-cal-event-dot" style={{ background: ev.label_color }} />
                            {ev.name}
                          </button>
                        </td>
                        <td>{fmtDate(ev.starts_at)} {fmtTime(ev.starts_at)} – {fmtTime(ev.ends_at)}</td>
                        <td>{ev.location || '—'}</td>
                        <td>{ev.client_company || ev.client_name || '—'}</td>
                        <td>
                          <span className={`events-status events-status-${ev.status.toLowerCase()}`}>
                            {ev.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={`ws-cal-grid ws-cal-grid-${view}`}>
              {view !== 'day' && (
                <div className="ws-cal-weekdays">
                  {WEEKDAYS.map((label) => (
                    <div key={label} className="ws-cal-weekday">{label}</div>
                  ))}
                </div>
              )}
              <div className={`ws-cal-days ws-cal-days-${view}`}>
                {days.map((day) => {
                  const inMonth = day.getMonth() === cursor.getMonth();
                  const isToday = sameDay(day, new Date());
                  const dayEvents = eventsOnDay(events, day);
                  return (
                    <div
                      key={day.toISOString()}
                      className={[
                        'ws-cal-day',
                        !inMonth && view === 'month' ? 'is-other' : '',
                        isToday ? 'is-today' : '',
                      ].filter(Boolean).join(' ')}
                    >
                      <div className="ws-cal-daynum">
                        <span className={isToday ? 'ws-cal-today-num' : undefined}>{day.getDate()}</span>
                      </div>
                      <div className="ws-cal-day-events">
                        {dayEvents.slice(0, maxChips).map(renderEventChip)}
                        {dayEvents.length > maxChips && (
                          <div className="ws-cal-more">+{dayEvents.length - maxChips} more</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <SlideOver
        open={Boolean(drawer)}
        title={drawer?.mode === 'edit' ? 'Edit Event' : 'Event Details'}
        onClose={() => setDrawer(null)}
      >
        {drawer?.mode === 'detail' && (
          <EventDetail
            key={`detail-${drawer.id}`}
            id={drawer.id}
            onClose={() => setDrawer(null)}
            onEdit={(id) => setDrawer({ mode: 'edit', id })}
            onDeleted={() => {
              setDrawer(null);
              setToast('Event deleted.');
              window.setTimeout(() => setToast(''), 3500);
            }}
            onStatusChanged={(status) => {
              setToast(`Event marked as ${status}.`);
              window.setTimeout(() => setToast(''), 3500);
            }}
          />
        )}
        {drawer?.mode === 'edit' && (
          <EventForm
            key={`edit-${drawer.id}`}
            id={drawer.id}
            onClose={() => setDrawer({ mode: 'detail', id: drawer.id })}
            onSaved={() => {
              setDrawer({ mode: 'detail', id: drawer.id });
              setToast('Event updated.');
              window.setTimeout(() => setToast(''), 3500);
            }}
          />
        )}
      </SlideOver>

      {toast && <div className="toast-success">{toast}</div>}
    </>
  );
}
