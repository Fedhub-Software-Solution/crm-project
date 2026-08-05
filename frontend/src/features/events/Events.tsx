import { useEffect, useMemo, useState } from 'react';
import Header from '../../shared/components/Header';
import SlideOver from '../../shared/components/SlideOver';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import EventForm from './EventForm';
import EventDetail from './EventDetail';
import {
  useGetEventsQuery,
  useDeleteEventMutation,
  useGetUsersQuery,
  useGetClientsQuery,
} from '../../shared/api/api';
import { IconPlus, IconSearch, IconCalendar } from '../../shared/components/Icons';
import type { CrmEvent } from '../../shared/types';

type CalView = 'month' | 'week' | 'day' | 'list';
type LayoutMode = 'calendar' | 'table';
type EventDrawer =
  | { mode: 'add'; date?: string }
  | { mode: 'edit'; id: number }
  | { mode: 'detail'; id: number };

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

function IconListView(props: { size?: number }) {
  const s = props.size ?? 16;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}

export default function Events() {
  const [layout, setLayout] = useState<LayoutMode>('calendar');
  const [view, setView] = useState<CalView>('month');
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [employeeId, setEmployeeId] = useState('all');
  const [clientId, setClientId] = useState('all');
  const [status, setStatus] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<CrmEvent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [eventDrawer, setEventDrawer] = useState<EventDrawer | null>(null);

  const { data: users = [] } = useGetUsersQuery();
  const { data: clients = [] } = useGetClientsQuery({});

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
      search: search || undefined,
      from: range.from,
      to: range.to,
      employee_id: employeeId === 'all' ? undefined : employeeId,
      client_id: clientId === 'all' ? undefined : clientId,
      status: status === 'all' ? undefined : status,
    }),
    [search, range.from, range.to, employeeId, clientId, status]
  );

  const { data: events = [], isLoading, isFetching } = useGetEventsQuery(queryArgs);
  const [deleteEvent] = useDeleteEventMutation();

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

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

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteEvent(pendingDelete.id).unwrap();
      setPendingDelete(null);
      setToast('Event deleted.');
    } catch {
      window.alert('Failed to delete event.');
    } finally {
      setDeleting(false);
    }
  };

  const renderEventChip = (ev: CrmEvent) => (
    <button
      key={ev.id}
      type="button"
      className="ws-cal-event"
      title={`${ev.name} • ${ev.status}`}
      onClick={(e) => {
        e.stopPropagation();
        setEventDrawer({ mode: 'detail', id: ev.id });
      }}
    >
      <span className="ws-cal-event-dot" style={{ background: ev.label_color || '#22c55e' }} />
      <span className="ws-cal-event-text">
        {fmtTime(ev.starts_at)} {ev.name}
      </span>
    </button>
  );

  const days = view === 'week' ? weekDays(cursor) : view === 'day' ? [cursor] : monthGrid(cursor);
  const effectiveView = layout === 'table' ? 'list' : view;
  const maxChips = effectiveView === 'month' ? 3 : 12;

  return (
    <>
      <Header title="Events" breadcrumb="Events" />
      <div className="page-body events-page">
        <div className="ws-events-filters">
          <label className="ws-filter">
            <span>Employee</span>
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="all">All</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </label>
          <label className="ws-filter">
            <span>Client</span>
            <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="all">All</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.company_name || c.name}</option>
              ))}
            </select>
          </label>
          <label className="ws-filter">
            <span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </label>
          <div className="ws-events-search">
            <IconSearch size={15} />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Start typing to search"
            />
          </div>
        </div>

        <div className="ws-events-actions">
          <div className="ws-events-actions-left">
            <button type="button" className="btn btn-primary" onClick={() => setEventDrawer({ mode: 'add' })}>
              <IconPlus size={16} /> Add Event
            </button>
          </div>
          <div className="ws-layout-toggle">
            <button
              type="button"
              className={layout === 'calendar' ? 'active' : ''}
              title="Calendar"
              onClick={() => setLayout('calendar')}
            >
              <IconCalendar size={15} />
            </button>
            <button
              type="button"
              className={layout === 'table' ? 'active' : ''}
              title="List"
              onClick={() => { setLayout('table'); setView('list'); }}
            >
              <IconListView size={15} />
            </button>
          </div>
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
            {layout === 'calendar' ? (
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
            ) : (
              <div />
            )}
          </div>

          {(isLoading || isFetching) && <div className="ws-cal-loading">Loading events…</div>}

          {effectiveView === 'list' ? (
            <div className="ws-cal-list">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>When</th>
                    <th>Where</th>
                    <th>Employee</th>
                    <th>Client</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {events.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="ws-cal-empty">No events found.</td>
                    </tr>
                  ) : (
                    events.map((ev) => (
                      <tr key={ev.id}>
                        <td>
                          <button type="button" className="ws-cal-link" onClick={() => setEventDrawer({ mode: 'detail', id: ev.id })}>
                            <span className="ws-cal-event-dot" style={{ background: ev.label_color }} />
                            {ev.name}
                          </button>
                        </td>
                        <td>{fmtDate(ev.starts_at)} {fmtTime(ev.starts_at)} – {fmtTime(ev.ends_at)}</td>
                        <td>{ev.location || '—'}</td>
                        <td>{ev.employee_name || '—'}</td>
                        <td>{ev.client_company || ev.client_name || '—'}</td>
                        <td>
                          <span className={`events-status events-status-${ev.status.toLowerCase()}`}>
                            {ev.status}
                          </span>
                        </td>
                        <td>
                          <button type="button" className="btn-link" onClick={() => setPendingDelete(ev)}>Delete</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={`ws-cal-grid ws-cal-grid-${effectiveView}`}>
              {effectiveView !== 'day' && (
                <div className="ws-cal-weekdays">
                  {WEEKDAYS.map((label) => (
                    <div key={label} className="ws-cal-weekday">{label}</div>
                  ))}
                </div>
              )}
              <div className={`ws-cal-days ws-cal-days-${effectiveView}`}>
                {days.map((day) => {
                  const inMonth = day.getMonth() === cursor.getMonth();
                  const isToday = sameDay(day, new Date());
                  const dayEvents = eventsOnDay(events, day);
                  return (
                    <div
                      key={day.toISOString()}
                      className={[
                        'ws-cal-day',
                        !inMonth && effectiveView === 'month' ? 'is-other' : '',
                        isToday ? 'is-today' : '',
                      ].filter(Boolean).join(' ')}
                      onClick={() => setEventDrawer({ mode: 'add', date: day.toISOString().slice(0, 10) })}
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
        open={Boolean(eventDrawer)}
        size={eventDrawer?.mode === 'detail' ? 'default' : 'wide'}
        title={
          eventDrawer?.mode === 'detail'
            ? 'Event Details'
            : eventDrawer?.mode === 'edit'
              ? 'Edit Event'
              : 'Add Event'
        }
        onClose={() => setEventDrawer(null)}
      >
        {eventDrawer?.mode === 'detail' && (
          <EventDetail
            key={`detail-${eventDrawer.id}`}
            id={eventDrawer.id}
            onClose={() => setEventDrawer(null)}
            onEdit={(id) => setEventDrawer({ mode: 'edit', id })}
            onDeleted={() => {
              setEventDrawer(null);
              setToast('Event deleted.');
            }}
            onStatusChanged={(status) => setToast(`Event marked as ${status}.`)}
          />
        )}
        {eventDrawer && eventDrawer.mode !== 'detail' && (
          <EventForm
            key={
              eventDrawer.mode === 'edit'
                ? `edit-${eventDrawer.id}`
                : `add-${eventDrawer.date || 'today'}`
            }
            id={eventDrawer.mode === 'edit' ? eventDrawer.id : undefined}
            initialDate={eventDrawer.mode === 'add' ? eventDrawer.date : undefined}
            onClose={() => {
              if (eventDrawer.mode === 'edit') {
                setEventDrawer({ mode: 'detail', id: eventDrawer.id });
              } else {
                setEventDrawer(null);
              }
            }}
            onSaved={() => {
              if (eventDrawer.mode === 'edit') {
                setEventDrawer({ mode: 'detail', id: eventDrawer.id });
                setToast('Event updated.');
              } else {
                setEventDrawer(null);
                setToast('Event created.');
              }
            }}
          />
        )}
      </SlideOver>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete event"
        message={pendingDelete ? `Delete “${pendingDelete.name}”?` : ''}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
      {toast && <div className="toast-success">{toast}</div>}
    </>
  );
}
