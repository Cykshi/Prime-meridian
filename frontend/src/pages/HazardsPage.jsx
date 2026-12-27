import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  ChevronUp,
  Clock,
  CloudLightning,
  ExternalLink,
  Flame,
  MapPin,
  Mountain,
  Newspaper,
} from "lucide-react";
import LiveHudPanel, { HudPanelShell } from "../components/ui/LiveHudPanel";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import {
  fetchActiveVolcanoes,
  fetchRecentEarthquakes,
  getActiveStorms,
  getActiveWildfires,
  getHazardDetails,
} from "../services/hazardsService";
import { formatCoordinates } from "../utils/coordinates";

const DEFAULT_GLOBE_VIEW = {
  lat: 20.59,
  lng: 78.96,
  altitude: 18000000,
};

const HAZARD_CONFIG = {
  volcanoes: {
    title: "Active Volcanoes",
    categoryLabel: "Volcanic Activity",
    subtitle: "NASA EONET Open Events",
    badgeClass: "bg-orange-500/20 text-orange-300 border-orange-500/30",
    dotClass: "bg-orange-500",
    icon: Mountain,
    fetcher: fetchActiveVolcanoes,
    flyAltitude: 650000,
  },
  wildfires: {
    title: "Wildfires",
    categoryLabel: "Active Wildfire",
    subtitle: "NASA EONET Open Events",
    badgeClass: "bg-red-500/20 text-red-300 border-red-500/30",
    dotClass: "bg-red-500",
    icon: Flame,
    fetcher: getActiveWildfires,
    flyAltitude: 650000,
  },
  storms: {
    title: "Storms & Floods",
    categoryLabel: "Severe Weather",
    subtitle: "NASA EONET Severe Storms & Floods",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/30",
    dotClass: "bg-sky-400",
    icon: CloudLightning,
    fetcher: getActiveStorms,
    flyAltitude: 1100000,
  },
  earthquakes: {
    title: "Earthquakes (M4.0+)",
    categoryLabel: "Seismic Event",
    subtitle: "USGS Past 7 Days",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    dotClass: "bg-amber-400",
    icon: Activity,
    fetcher: (signal) =>
      fetchRecentEarthquakes({ minMagnitude: 4.0, days: 7 }, signal),
    flyAltitude: 950000,
  },
};

function formatObservedTime(isoString) {
  if (!isoString) return "Time unavailable";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EventDetailCard({ event, config, detailsState, onBack, onCollapse }) {
  const Icon = config.icon;
  const details = detailsState.data;

  return (
    <HudPanelShell onClickOutside={onCollapse}>
      {/* Back to list */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-300/40 hover:bg-sky-400/12 hover:text-sky-200"
        >
          <ArrowLeft size={14} />
          <span>Back to list</span>
        </button>

        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${config.badgeClass}`}
          >
            {event.subCategory || config.categoryLabel}
          </span>
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Minimize panel"
            title="Minimize panel"
            className="rounded-lg border border-white/10 bg-white/[0.06] p-1.5 text-slate-300 transition-colors hover:border-sky-300/35 hover:bg-sky-400/12 hover:text-white"
          >
            <ChevronUp size={13} />
          </button>
        </div>
      </div>

      {/* Scrollable detail content */}
      <div className="sidebar-scroll flex-1 space-y-3.5 overflow-y-auto pr-0.5">
        {/* Real Wikipedia thumbnail or clean subtle placeholder */}
        <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/70">
          {details?.imageUrl ? (
            <img
              src={details.imageUrl}
              alt={event.title}
              className="h-36 w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-28 flex-col items-center justify-center gap-1.5 text-slate-400">
              <Icon size={24} className="text-emerald-400/80" />
              <span className="text-[11px]">
                {detailsState.loading
                  ? "Checking Wikipedia imagery..."
                  : "No reference image available"}
              </span>
            </div>
          )}
        </div>

        {/* Title & core metadata */}
        <div>
          <h2 className="text-base font-bold leading-snug text-white">
            {event.title}
          </h2>
          <div className="mt-2 flex flex-col gap-1.5 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={12} className="shrink-0 text-emerald-400" />
              {formatCoordinates(event.lat, event.lng, 3)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock size={12} className="shrink-0 text-slate-400" />
              {formatObservedTime(event.observedAt)}
            </span>
          </div>
        </div>

        {/* Official metrics for earthquakes */}
        {event.category === "earthquakes" && (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Magnitude
              </p>
              <p className="mt-0.5 text-base font-black text-amber-300">
                {typeof event.magnitude === "number"
                  ? `M ${event.magnitude.toFixed(1)}`
                  : "--"}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Depth
              </p>
              <p className="mt-0.5 text-base font-black text-white">
                {typeof event.depthKm === "number"
                  ? `${event.depthKm} km`
                  : "--"}
              </p>
            </div>
          </div>
        )}

        {/* Scientific summary from Wikipedia */}
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
              <BookOpen size={12} className="text-emerald-400" />
              Background Summary
            </span>
            {details?.wikiUrl && (
              <a
                href={details.wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400 hover:underline"
              >
                Wikipedia
                <ExternalLink size={10} />
              </a>
            )}
          </div>
          {detailsState.loading ? (
            <p className="text-xs text-slate-400">Loading reference summary...</p>
          ) : details?.summary ? (
            <p className="text-xs leading-relaxed text-slate-300">
              {details.summary}
            </p>
          ) : (
            <p className="text-xs text-slate-400">
              No Wikipedia background summary found for this location.
            </p>
          )}
        </div>

        {/* Recent related news */}
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
            <Newspaper size={12} className="text-emerald-400" />
            Recent Related Headlines
          </div>

          {detailsState.loading ? (
            <p className="text-xs text-slate-400">Fetching headlines...</p>
          ) : details?.news && details.news.length > 0 ? (
            <ul className="space-y-2">
              {details.news.map((item, idx) => (
                <li key={`${item.url}-${idx}`}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block rounded-lg border border-white/5 bg-white/[0.03] p-2 transition-colors hover:border-emerald-500/30 hover:bg-white/10"
                  >
                    <p className="text-xs font-medium leading-snug text-slate-100 group-hover:text-emerald-300">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {item.source}
                      {item.publishedAt
                        ? ` • ${formatObservedTime(item.publishedAt)}`
                        : ""}
                    </p>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">No recent headlines found.</p>
          )}
        </div>

        {/* Official source link */}
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs">
          <span className="text-slate-400">
            Source:{" "}
            <strong className="font-semibold text-slate-200">
              {event.source}
            </strong>
          </span>
          {event.sourceUrl && (
            <a
              href={event.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-400 hover:underline"
            >
              Official Record
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
    </HudPanelShell>
  );
}

function HazardsPage({ type = "volcanoes" }) {
  const config = HAZARD_CONFIG[type] || HAZARD_CONFIG.volcanoes;
  const Icon = config.icon;

  const [state, setState] = useState({
    loading: true,
    events: [],
    error: null,
  });
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [detailsState, setDetailsState] = useState({
    loading: false,
    data: null,
    error: null,
  });
  const [flyToTarget, setFlyToTarget] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Load main hazard feed
  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setState({ loading: true, events: [], error: null });
      setSelectedEvent(null);
      setDetailsState({ loading: false, data: null, error: null });
      setFlyToTarget(null);

      try {
        const data = await config.fetcher(controller.signal);
        setState({
          loading: false,
          events: Array.isArray(data?.events) ? data.events : [],
          error: null,
        });
      } catch (err) {
        if (err.name === "AbortError") return;
        setState({
          loading: false,
          events: [],
          error: err.message || "Failed to load hazard observations.",
        });
      }
    }

    load();
    return () => controller.abort();
  }, [type, config, reloadNonce]);

  // Fetch Wikipedia summary + related news whenever an event is selected
  useEffect(() => {
    if (!selectedEvent) return undefined;

    const controller = new AbortController();

    async function loadDetails() {
      setDetailsState({ loading: true, data: null, error: null });
      try {
        const data = await getHazardDetails(selectedEvent, controller.signal);
        setDetailsState({ loading: false, data, error: null });
      } catch (err) {
        if (err.name === "AbortError") return;
        setDetailsState({
          loading: false,
          data: null,
          error: err.message || "Failed to load details.",
        });
      }
    }

    loadDetails();
    return () => controller.abort();
  }, [selectedEvent]);

  const handleSelectEvent = useCallback(
    (event) => {
      setSelectedEvent(event);
      setPanelCollapsed(false);
      setFlyToTarget({
        lat: event.lat,
        lng: event.lng,
        altitude: config.flyAltitude,
        key: `${event.id}-${Date.now()}`,
      });
    },
    [config.flyAltitude]
  );

  const handleBackToList = useCallback(() => {
    setSelectedEvent(null);
    setDetailsState({ loading: false, data: null, error: null });
    setFlyToTarget({
      ...DEFAULT_GLOBE_VIEW,
      key: `reset-${Date.now()}`,
    });
  }, []);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.events;
    return state.events.filter((ev) => {
      const hay = [
        ev.title,
        ev.subCategory,
        ev.category,
        ev.source,
        typeof ev.magnitude === "number" ? `m${ev.magnitude.toFixed(1)}` : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [state.events, searchQuery]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed 3D satellite globe with live hazard markers */}
      <GlobeCanvas
        markers={state.events}
        selectedMarkerId={selectedEvent?.id || null}
        flyToTarget={flyToTarget}
        onMarkerSelect={handleSelectEvent}
      />

      {/* Right-side floating translucent HUD panel (Event Detail View OR Collapsible Searchable List) */}
      {selectedEvent && !panelCollapsed ? (
        <div className="pointer-events-none fixed top-4 right-4 bottom-8 z-20 flex w-84 max-w-[calc(100vw-2rem)] flex-col gap-3">
          <EventDetailCard
            event={selectedEvent}
            config={config}
            detailsState={detailsState}
            onBack={handleBackToList}
            onCollapse={() => setPanelCollapsed(true)}
          />
        </div>
      ) : (
        <LiveHudPanel
          icon={Icon}
          title={selectedEvent ? selectedEvent.title : config.title}
          subtitle={config.subtitle}
          count={
            !state.loading && !state.error
              ? searchQuery.trim()
                ? `${filteredEvents.length}/${state.events.length}`
                : state.events.length
              : null
          }
          badgeClass={config.badgeClass}
          isCollapsed={panelCollapsed}
          onToggleCollapse={() => setPanelCollapsed((v) => !v)}
          onRefresh={() => setReloadNonce((n) => n + 1)}
          refreshing={state.loading}
          refreshLabel="Refresh hazard feed"
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Filter location, country, or event..."
        >
          <div className="sidebar-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {state.loading && (
              <div className="py-10 text-center text-xs text-slate-400">
                Loading live {config.title.toLowerCase()}...
              </div>
            )}

            {!state.loading && state.error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                <p className="font-semibold">Unable to load feed</p>
                <p className="mt-1 opacity-85">{state.error}</p>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="mt-2 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
                >
                  Retry
                </button>
              </div>
            )}

            {!state.loading && !state.error && filteredEvents.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-400">
                {searchQuery.trim()
                  ? `No hazard events match "${searchQuery}".`
                  : "No active observations reported right now."}
              </div>
            )}

            {!state.loading &&
              !state.error &&
              filteredEvents.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => handleSelectEvent(event)}
                  className="flex w-full items-start gap-2.5 rounded-xl border border-white/5 bg-white/[0.04] px-3 py-2.5 text-left text-slate-200 transition-colors hover:border-sky-300/25 hover:bg-sky-400/10"
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      event.subCategory === "Floods"
                        ? "bg-teal-400"
                        : config.dotClass
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {event.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300/80">
                      {typeof event.magnitude === "number"
                        ? `M${event.magnitude.toFixed(1)} • `
                        : event.subCategory
                          ? `${event.subCategory} • `
                          : ""}
                      {formatObservedTime(event.observedAt)}
                    </p>
                  </div>
                </button>
              ))}
          </div>
        </LiveHudPanel>
      )}
    </div>
  );
}

export default HazardsPage;
