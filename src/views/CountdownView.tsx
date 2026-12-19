import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CalendarHeart, Hourglass, Pencil, Plus, Share2, Sparkles, Trash2 } from 'lucide-react';
import type { CountdownEvent } from '../types';
import { countdownLabel, nextCountdownTarget } from '../lib/countdown';
import { parseKey, prettyTime } from '../lib/date';
import { useStore } from '../lib/store';
import { downloadDataUrl } from '../lib/theme';
import { useUi } from '../lib/ui';
import { EmptyState } from '../components/EmptyState';

const pad = (n: number) => String(n).padStart(2, '0');

function splitDiff(ms: number) {
  const safe = Math.max(0, ms);
  return {
    days: Math.floor(safe / 86_400_000),
    hours: Math.floor(safe / 3_600_000) % 24,
    minutes: Math.floor(safe / 60_000) % 60,
    seconds: Math.floor(safe / 1000) % 60,
  };
}

export function CountdownView() {
  const { data, deleteCountdown, notify } = useStore();
  const { openModal } = useUi();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const sorted = useMemo(() => {
    const rank = (event: CountdownEvent) => {
      const past = nextCountdownTarget(event, now).past;
      return (event.pinned ? 0 : 2) + (past ? 1 : 0);
    };
    return [...data.countdowns].sort(
      (a, b) =>
        rank(a) - rank(b) ||
        nextCountdownTarget(a, now).target.getTime() - nextCountdownTarget(b, now).target.getTime(),
    );
  }, [data.countdowns, now]);
  const upcoming = sorted.filter((e) => !nextCountdownTarget(e, now).past);
  const past = sorted.filter((e) => nextCountdownTarget(e, now).past);
  const featured = upcoming[0] ?? past[0];

  const remove = (event: CountdownEvent) => {
    if (window.confirm(`Remove “${event.title}” from your countdowns?`)) deleteCountdown(event.id);
  };

  /** Draw the featured moment as a picture card and open the phone share sheet. */
  const shareCard = (event: CountdownEvent) => {
    try {
      const W = 1080;
      const H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const info = nextCountdownTarget(event, now);
      const label = countdownLabel(event, now);
      const style = event.style ?? 'gradient';
      const light = style === 'minimal';
      if (light) {
        ctx.fillStyle = '#fbfaf7';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = event.color;
        ctx.fillRect(0, 0, W, 22);
      } else {
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, event.color);
        grad.addColorStop(1, '#14182a');
        ctx.fillStyle = style === 'solid' ? event.color : grad;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.beginPath();
        ctx.arc(W - 120, 180, 280, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(120, H - 180, 220, 0, Math.PI * 2);
        ctx.fill();
      }
      const main = light ? '#1b2033' : '#ffffff';
      const soft = light ? 'rgba(27,32,51,0.62)' : 'rgba(255,255,255,0.78)';
      const accent = light ? event.color : '#ffffff';
      const family = event.font === 'serif' ? 'Georgia, serif' : event.font === 'mono' ? 'ui-monospace, Menlo, monospace' : 'Arial, Helvetica, sans-serif';

      const wrap = (text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) => {
        const words = text.split(/\s+/);
        let line = '';
        let lines = 0;
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width > maxWidth && line) {
            ctx.fillText(line, x, y + lines * lineHeight);
            lines += 1;
            line = word;
            if (lines >= maxLines) return;
          } else {
            line = test;
          }
        }
        if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
      };

      ctx.textAlign = 'center';
      ctx.fillStyle = soft;
      ctx.font = `600 34px ${family}`;
      ctx.fillText('TEMPO MOMENT', W / 2, 120);

      if (event.icon?.trim()) {
        ctx.font = '120px Arial, sans-serif';
        ctx.fillText(event.icon.trim().slice(0, 4), W / 2, 300);
      }

      ctx.fillStyle = main;
      ctx.font = `700 78px ${family}`;
      ctx.fillText(event.title.length > 26 ? `${event.title.slice(0, 25)}…` : event.title, W / 2, 420);

      ctx.fillStyle = soft;
      ctx.font = `500 34px ${family}`;
      const d = parseKey(info.dateKey);
      ctx.fillText(`${format(d, 'EEEE, MMMM d, yyyy')}${event.time ? ` · ${prettyTime(event.time)}` : ''}`, W / 2, 486);

      ctx.fillStyle = accent;
      ctx.font = `800 190px ${family}`;
      ctx.fillText(label.big, W / 2, 760);
      ctx.fillStyle = soft;
      ctx.font = `600 44px ${family}`;
      ctx.fillText(label.small.toUpperCase(), W / 2, 830);

      if (event.note) {
        ctx.fillStyle = main;
        ctx.font = `italic 400 38px ${family}`;
        wrap(event.note, W / 2, 960, 820, 52, 3);
      }

      ctx.fillStyle = soft;
      ctx.font = `600 30px ${family}`;
      ctx.fillText('Made with Tempo', W / 2, H - 80);

      const slug = event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moment';
      downloadDataUrl(`tempo-moment-${slug}.png`, canvas.toDataURL('image/png'));
      notify('Moment card ready to save or share', 'success');
    } catch {
      notify('Could not make the moment card on this device.', 'warning');
    }
  };

  const dateLine = (event: CountdownEvent) => {
    const info = nextCountdownTarget(event, now);
    const d = parseKey(info.dateKey);
    return `${format(d, 'EEEE, MMMM d, yyyy')}${event.time ? ` · ${prettyTime(event.time)}` : ''}`;
  };

  const cardMeta = (event: CountdownEvent) => countdownLabel(event, now);

  const featuredInfo = featured ? nextCountdownTarget(featured, now) : null;
  const featuredLabel = featured ? countdownLabel(featured, now) : null;
  const heroDiff = featured && featuredInfo && !featuredInfo.past ? splitDiff(featuredInfo.target.getTime() - now.getTime()) : null;
  const others = sorted.filter((e) => e.id !== featured?.id);
  const featuredStyle = featured?.style ?? 'gradient';
  const featuredFont = featured?.font ?? 'sans';
  const featuredBackground =
    featured && featuredStyle === 'gradient'
      ? `linear-gradient(135deg, ${featured.color} 0%, color-mix(in srgb, ${featured.color} 62%, #14182a) 100%)`
      : featured && featuredStyle === 'solid'
        ? featured.color
        : undefined;
  const heroUnits = heroDiff
    ? [
        { value: heroDiff.days, label: heroDiff.days === 1 ? 'day' : 'days' },
        { value: heroDiff.hours, label: heroDiff.hours === 1 ? 'hour' : 'hours' },
        { value: heroDiff.minutes, label: heroDiff.minutes === 1 ? 'minute' : 'minutes' },
        ...(featured?.showSeconds !== false ? [{ value: heroDiff.seconds, label: heroDiff.seconds === 1 ? 'second' : 'seconds' }] : []),
      ]
    : [];

  return (
    <div className="tool-page countdown-page">
      <div className="page-head page-head-plain">
        <div className="page-head-row">
          <div className="page-head-text">
            <h1 className="page-title">Countdowns</h1>
          </div>
          <div className="page-head-actions">
            <button className="btn btn-ghost" onClick={() => openModal({ type: 'settings', tab: 'widgets' })}>
              Widgets
            </button>
            <button className="btn btn-primary" onClick={() => openModal({ type: 'event' })}>
              <Plus size={16} /> New countdown
            </button>
          </div>
        </div>
      </div>

      <div className="tool-content">
        {!featured ? (
          <div className="panel empty-panel">
            <EmptyState
              title="No countdowns"
              action={<button className="btn btn-primary" onClick={() => openModal({ type: 'event' })}><Plus size={16} /> Create a countdown</button>}
            />
          </div>
        ) : (
          <>
            <section
              className={`countdown-hero cd-style-${featuredStyle} cd-font-${featuredFont}`}
              style={{ ...(featuredBackground ? { background: featuredBackground } : {}), ['--cd-color' as string]: featured.color }}
            >
              {featuredStyle !== 'minimal' && featuredStyle !== 'glass' && (
                <>
                  <span className="cd-orb cd-orb-a" />
                  <span className="cd-orb cd-orb-b" />
                  <span className="cd-orb cd-orb-c" />
                </>
              )}
              <div className="cd-hero-top">
                <span className="cd-hero-label">{featured.icon?.trim() ? <span className="cd-hero-emoji">{featured.icon}</span> : <Sparkles size={14} />} {upcoming.length > 0 ? 'Next up' : 'Days since'}{featured.pinned ? ' · Pinned' : ''}</span>
                <div className="cd-hero-actions">
                  <button className="cd-hero-edit" onClick={() => shareCard(featured)}>
                    <Share2 size={14} /> Share card
                  </button>
                  <button className="cd-hero-edit" onClick={() => openModal({ type: 'event', eventId: featured.id })}>
                    <Pencil size={14} /> Edit
                  </button>
                </div>
              </div>
              <div className="cd-hero-main">
                <div className="cd-hero-text">
                  <h2>{featured.title}</h2>
                  <p className="cd-hero-date"><CalendarHeart size={16} /> {dateLine(featured)}</p>
                  {featured.note && <p className="cd-hero-note">{featured.note}</p>}
                </div>
                {heroDiff ? (
                  <div className="cd-hero-time">
                    {heroUnits.map((unit) => (
                      <div key={unit.label} className="cd-unit">
                        <strong>{pad(unit.value)}</strong>
                        <span>{unit.label}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="cd-hero-time cd-hero-since">
                    <div className="cd-unit">
                      <strong>{featuredLabel?.big === 'Today' ? 'Today' : featuredLabel?.big}</strong>
                      <span>{featuredLabel?.small}</span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {others.length > 0 && (
              <>
                <div className="section-heading-row">
                  <h2>On the horizon</h2>
                  <span>{others.length} more {others.length === 1 ? 'moment' : 'moments'}</span>
                </div>
                <div className="countdown-grid">
                  {others.map((event) => {
                    const meta = cardMeta(event);
                    const isPast = meta.past && !meta.today;
                    const cardStyle = event.style ?? 'gradient';
                    const cardFont = event.font ?? 'sans';
                    return (
                      <article
                        key={event.id}
                        className={`countdown-card panel cd-style-${cardStyle} cd-font-${cardFont} ${isPast ? 'is-past' : ''}`}
                        style={{ ['--cd-color' as string]: event.color }}
                      >
                        <span className="cd-card-stripe" style={{ background: event.color }} />
                        <div className="cd-card-top">
                          <span className="cd-card-icon" style={{ background: `${event.color}1c`, color: event.color }}>
                            {event.icon?.trim() ? <span className="cd-card-emoji">{event.icon}</span> : <Hourglass size={18} />}
                          </span>
                          <div className="cd-card-actions">
                            <button className="icon-btn" onClick={() => openModal({ type: 'event', eventId: event.id })} aria-label={`Edit ${event.title}`} title="Edit countdown"><Pencil size={14} /></button>
                            <button className="icon-btn danger-hover" onClick={() => remove(event)} aria-label={`Delete ${event.title}`} title="Delete countdown"><Trash2 size={14} /></button>
                          </div>
                        </div>
                        <h3>{event.title}</h3>
                        <p className="cd-card-date">{dateLine(event)}</p>
                        {event.note && <p className="cd-card-note">{event.note}</p>}
                        <div className="cd-card-foot">
                          <span className="cd-card-big" style={{ color: isPast ? 'var(--text-3)' : event.color }}>{meta.big}</span>
                          <span className="cd-card-small">{meta.small}</span>
                        </div>
                      </article>
                    );
                  })}

                  <button className="countdown-add-card" onClick={() => openModal({ type: 'event' })}>
                    <span className="cd-add-icon"><Plus size={20} /></span>
                    <strong>Add countdown</strong>
                  </button>
                </div>
              </>
            )}

            {others.length === 0 && (
              <button className="countdown-add-card countdown-add-wide" onClick={() => openModal({ type: 'event' })}>
                <span className="cd-add-icon"><Plus size={20} /></span>
                <strong>Add countdown</strong>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
