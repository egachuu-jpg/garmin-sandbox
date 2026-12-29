'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Maximize, Moon, Sun } from 'lucide-react';
import { Segmented } from '@/components/ui/controls';
import { fmtCalendarDate, fmtMiles, METERS_PER_MILE } from '@/lib/format';
import { fetchJson, sendJson, useCachedJson } from '@/lib/use-cached-json';
import { routableSport, type ScheduledWorkout } from '@/lib/workouts';
import { BottomSheet, type SheetSnap } from './BottomSheet';
import { DrawHeader, DrawPanel } from './DrawPanel';
import type { MapLine, MapTheme } from './RouteMap';
import { SavedPanel } from './SavedPanel';
import { SaveRouteSheet, type RouteDraft } from './SaveRouteSheet';
import { AddPlace, StartPicker } from './StartPicker';
import { SuggestAction, SuggestForm, SuggestResults, type RouteRequest } from './SuggestPanel';
import type {
  Candidate,
  MapPoint,
  Place,
  RouteGeometry,
  SavedRoute,
  Snapped,
  SportPrefs,
  SuggestResponse,
} from './types';

// MapLibre is ~250 KB and needs WebGL, so it loads on its own: the panel is
// usable while the map arrives.
const RouteMap = dynamic(() => import('./RouteMap'), { ssr: false });

const MODES = [['suggest', 'Suggest'], ['draw', 'Draw'], ['saved', 'Saved']] as const;
type Mode = (typeof MODES)[number][0];

const ACTIVE_COLOR = '#37cf96';
const ALT_COLORS = ['#4b8ff0', '#d97a2b', '#c060c8']; // one per suggestion
const candidateColor = (index: number, selected: number) =>
  index === selected ? ACTIVE_COLOR : ALT_COLORS[index % ALT_COLORS.length];
const FALLBACK_CENTER: MapPoint = { lat: 44.95, lng: -93.27 }; // Twin Cities, until a place is saved
const THEME_KEY = 'gc:map-theme';

/** Identifies what a routed line was computed from, so it's never fetched twice. */
const snapKey = (points: MapPoint[], { sport, prefs }: SportPrefs) =>
  JSON.stringify([points, sport, prefs.surface, prefs.avoidBusyRoads]);

const keyOf = (w: ScheduledWorkout) => `${w.date}:${w.detailId}`;

// Stable reference, so the markers don't rebuild on every render outside Draw.
const NO_POINTS: MapPoint[] = [];

type Props = {
  today: string;
  /** Preselect the workout on this date (linked from Training). */
  workoutDate: string | null;
};

export function RouteBuilder({ today, workoutDate }: Props) {
  const [mode, setMode] = useState<Mode>('suggest');

  // Layout: a full-height map with the controls in a draggable sheet. The sheet
  // drops to 'peek' when the map is needed and rises when there's something to
  // read or type.
  const [snap, setSnap] = useState<SheetSnap>('half');
  const [areaHeight, setAreaHeight] = useState(0);
  const [sheetHeight, setSheetHeight] = useState(0);
  const areaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = areaRef.current!;
    const ro = new ResizeObserver(() => setAreaHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [theme, setTheme] = useState<MapTheme>('dark');
  useEffect(() => {
    if (localStorage.getItem(THEME_KEY) === 'light') setTheme('light');
  }, []);
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
  };

  const [fitCount, setFitCount] = useState(0);
  const refit = () => setFitCount(n => n + 1);

  // --- Start point
  const { data: placeData, reload: reloadPlaces } = useCachedJson<{ places: Place[] }>('/api/places');
  const places = placeData?.places ?? [];
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [customStart, setCustomStart] = useState<MapPoint | null>(null);
  // What the next map tap means, besides adding a point in Draw.
  const [tapFor, setTapFor] = useState<'start' | 'place' | null>(null);
  const [placePin, setPlacePin] = useState<MapPoint | null>(null);

  // The API returns the default first.
  const place = places.find(p => p.id === placeId) ?? places[0] ?? null;
  const startPoint: MapPoint | null = customStart ?? place;

  // --- Suggest
  const { data: schedule } = useCachedJson<{ workouts: ScheduledWorkout[] }>('/api/workouts');
  const workouts = useMemo(
    () => (schedule?.workouts ?? []).filter(w => w.date >= today && !w.completed && routableSport(w)),
    [schedule, today]
  );
  const [request, setRequest] = useState<RouteRequest>({
    sport: 'running',
    distanceMi: '5.0',
    date: workoutDate ?? today,
    prefs: { surface: 'mixed', elevation: 'any', shape: 'loop', avoidBusyRoads: true },
  });
  const [workoutKey, setWorkoutKey] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestResponse | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState(0);
  const [editingRequest, setEditingRequest] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  const selectedWorkout = workouts.find(w => keyOf(w) === workoutKey) ?? null;

  const selectWorkout = useCallback((w: ScheduledWorkout | null) => {
    setWorkoutKey(w && keyOf(w));
    if (!w) return;
    setRequest(r => ({
      ...r,
      sport: routableSport(w) ?? r.sport,
      date: w.date,
      distanceMi: w.distanceMeters ? fmtMiles(w.distanceMeters) : r.distanceMi,
    }));
  }, []);

  // Arrived from a workout on Training: pick it once the schedule is in.
  const linkedRef = useRef(false);
  useEffect(() => {
    if (!workoutDate || linkedRef.current) return;
    const match = workouts.find(w => w.date === workoutDate);
    if (!match) return;
    linkedRef.current = true;
    selectWorkout(match);
  }, [workouts, workoutDate, selectWorkout]);

  const miles = parseFloat(request.distanceMi);

  const generate = async () => {
    if (!startPoint) return;
    setGenerating(true);
    setGenerateError('');
    try {
      const next = await sendJson<SuggestResponse>('/api/routes/suggest', 'POST', {
        sport: request.sport,
        distanceMeters: miles * METERS_PER_MILE,
        date: request.date,
        start: { lat: startPoint.lat, lng: startPoint.lng },
        prefs: request.prefs,
      });
      setResult(next);
      setSelectedCandidate(0);
      setEditingRequest(false);
      setSnap('half');
      refit();
    } catch {
      setGenerateError('Couldn’t build routes from there. Try another start point or distance.');
    } finally {
      setGenerating(false);
    }
  };

  // --- Draw
  const [drawing, setDrawing] = useState<SportPrefs>({ sport: request.sport, prefs: request.prefs });
  const [waypoints, setWaypoints] = useState<MapPoint[]>([]);
  const [routed, setRouted] = useState<(Snapped & { key: string }) | null>(null);
  const [snapping, setSnapping] = useState(false);
  const [snapError, setSnapError] = useState('');
  const [editing, setEditing] = useState<SavedRoute | null>(null);

  const wantedKey = snapKey(waypoints, drawing);
  // Keep showing the last line while its replacement loads.
  const snapped = waypoints.length >= 2 ? routed : null;
  const snappedIsCurrent = snapped?.key === wantedKey;

  useEffect(() => {
    setSnapError('');
    if (mode !== 'draw' || waypoints.length < 2 || snappedIsCurrent) {
      setSnapping(false);
      return;
    }
    setSnapping(true);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await fetchJson<Snapped>('/api/routes/directions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sport: drawing.sport,
            waypoints,
            surface: drawing.prefs.surface,
            avoidBusyRoads: drawing.prefs.avoidBusyRoads,
          }),
          signal: controller.signal,
        });
        setRouted({ ...data, key: wantedKey });
      } catch {
        if (controller.signal.aborted) return; // superseded by a newer edit
        setSnapError('Couldn’t find a path through that point. Undo it or move it.');
        setSnap(s => (s === 'peek' ? 'half' : s));
        setSnapping(false);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, waypoints, drawing, wantedKey, snappedIsCurrent]);

  const openInEditor = (points: MapPoint[], line: Snapped, using: SportPrefs, route: SavedRoute | null) => {
    setWaypoints(points);
    setRouted({ ...line, key: snapKey(points, using) });
    setDrawing(using);
    setEditing(route);
    setMode('draw');
    setSnap('peek'); // editing happens on the map
    refit();
  };

  // --- Saved
  const { data: savedData, error: savedFailed, reload: reloadSaved } = useCachedJson<{ routes: SavedRoute[] }>('/api/routes');
  const [selectedSaved, setSelectedSaved] = useState<string | null>(null);
  const [geometry, setGeometry] = useState<Record<string, RouteGeometry>>({});
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [draft, setDraft] = useState<RouteDraft | null>(null);

  const saved = savedData?.routes.find(r => r.id === selectedSaved) ?? null;
  const savedGeometry = selectedSaved ? geometry[selectedSaved] : undefined;

  const selectSaved = (id: string) => {
    setSelectedSaved(id);
    setDeleteFailed(false);
    refit();
    if (geometry[id]) return;
    fetchJson<RouteGeometry>(`/api/routes/${id}`)
      .then(({ data }) => setGeometry(g => ({ ...g, [id]: data })))
      .catch(() => {}); // the outline stays on the map; selecting again retries
  };

  const deleteSaved = async (route: SavedRoute) => {
    setDeleteFailed(false);
    try {
      await sendJson(`/api/routes/${route.id}`, 'DELETE');
      setSelectedSaved(null);
      if (editing?.id === route.id) setEditing(null);
      await reloadSaved();
    } catch {
      setDeleteFailed(true);
    }
  };

  const onSaved = async (id: string) => {
    setDraft(null);
    setEditing(null);
    setGeometry(({ [id]: _stale, ...rest }) => rest);
    await reloadSaved();
    setMode('saved');
    setSnap('half');
    selectSaved(id);
  };

  // --- Map
  const lines = useMemo((): MapLine[] => {
    if (mode === 'suggest') {
      return (result?.candidates ?? []).map((c, i) => ({
        id: `candidate-${i}`,
        coordinates: c.geojson.coordinates,
        color: candidateColor(i, selectedCandidate),
        dim: i !== selectedCandidate,
      }));
    }
    if (mode === 'draw') {
      return snapped ? [{ id: 'draft', coordinates: snapped.geojson.coordinates, color: ACTIVE_COLOR }] : [];
    }
    return saved
      ? [{ id: saved.id, coordinates: savedGeometry?.geojson.coordinates ?? saved.preview, color: ACTIVE_COLOR }]
      : [];
  }, [mode, result, selectedCandidate, snapped, saved, savedGeometry]);

  const handleMapClick = (p: MapPoint) => {
    if (tapFor === 'place') {
      setPlacePin(p);
      setSnap('half'); // bring the name field back up
    } else if (tapFor === 'start') {
      setCustomStart(p);
      setTapFor(null);
      setSnap('half');
    } else if (mode === 'draw') {
      setWaypoints(w => [...w, p]);
    }
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setTapFor(null);
    setPlacePin(null);
    setSnap(next === 'draw' ? 'peek' : 'half');
    refit();
  };

  const formOpen = mode === 'suggest' && tapFor !== 'place' && (!result || editingRequest);
  const drawingMode = mode === 'draw' && tapFor !== 'place';

  return (
    <div ref={areaRef} className="relative h-full">
      <RouteMap
        lines={lines}
        waypoints={drawingMode ? waypoints : NO_POINTS}
        startPin={mode === 'saved' ? null : startPoint}
        pendingPin={placePin}
        center={startPoint ?? FALLBACK_CENTER}
        theme={theme}
        fitKey={`${mode}-${fitCount}-${selectedCandidate}-${place?.id}-${areaHeight > 0}`}
        bottomInset={sheetHeight}
        onMapClick={handleMapClick}
        onWaypointMove={(i, p) => setWaypoints(w => w.map((x, j) => (j === i ? p : x)))}
        onWaypointTap={i => setWaypoints(w => w.filter((_, j) => j !== i))}
      />

      <div className="absolute right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-10 flex flex-col overflow-hidden rounded-xl border border-surface-border bg-surface-card">
        <button
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Use the light map' : 'Use the dark map'}
          className="btn-icon !rounded-none text-body"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button onClick={refit} aria-label="Fit the route on screen" className="btn-icon !rounded-none border-t border-surface-border text-body">
          <Maximize size={18} />
        </button>
      </div>

      <BottomSheet
        containerHeight={areaHeight}
        onHeightChange={setSheetHeight}
        snap={snap}
        onSnapChange={setSnap}
        header={
          <div className="space-y-3">
            <Segmented label="Routes view" options={MODES} value={mode} onChange={changeMode} />
            {drawingMode && (
              <DrawHeader
                snapped={snapped}
                snapping={snapping}
                canSave={snappedIsCurrent}
                pointCount={waypoints.length}
                onUndo={() => setWaypoints(w => w.slice(0, -1))}
                onSave={() =>
                  snapped &&
                  setDraft({
                    name: editing?.name ?? `${fmtMiles(snapped.distanceMeters)} mi ${drawing.sport === 'running' ? 'run' : 'ride'}`,
                    updateId: editing?.id ?? null,
                    body: {
                      sport: drawing.sport,
                      distanceMeters: snapped.distanceMeters,
                      ascentMeters: snapped.ascentMeters,
                      geojson: snapped.geojson,
                      waypoints,
                      prefs: drawing.prefs,
                      source: 'manual',
                    },
                  })
                }
              />
            )}
            {tapFor === 'start' && <p className="text-sm text-warn">Tap the map where you want to start.</p>}
          </div>
        }
        footer={
          formOpen && (
            <SuggestAction
              disabled={!startPoint || !(miles > 0)}
              loading={generating}
              error={generateError}
              onGenerate={generate}
            />
          )
        }
      >
        {tapFor === 'place' ? (
          <AddPlace
            pin={placePin}
            onPin={setPlacePin}
            onCancel={() => {
              setTapFor(null);
              setPlacePin(null);
            }}
            onSaved={() => {
              setTapFor(null);
              setPlacePin(null);
              void reloadPlaces();
            }}
          />
        ) : mode === 'suggest' ? (
          !formOpen && result ? (
            <SuggestResults
              request={request}
              startName={customStart ? 'dropped pin' : place?.name ?? 'start'}
              result={result}
              selected={selectedCandidate}
              colorOf={i => candidateColor(i, selectedCandidate)}
              onSelect={setSelectedCandidate}
              onEditRequest={() => setEditingRequest(true)}
              onEdit={(c: Candidate) =>
                openInEditor(
                  c.waypoints,
                  { geojson: c.geojson, distanceMeters: c.distanceMeters, ascentMeters: c.ascentMeters },
                  { sport: request.sport, prefs: request.prefs },
                  null
                )
              }
              onSave={(c: Candidate) =>
                setDraft({
                  name: `${c.name}, ${fmtCalendarDate(request.date)}`,
                  updateId: null,
                  body: {
                    sport: request.sport,
                    workoutDate: request.date,
                    distanceMeters: c.distanceMeters,
                    ascentMeters: c.ascentMeters,
                    geojson: c.geojson,
                    waypoints: c.waypoints,
                    prefs: request.prefs,
                    wind: result.wind,
                    source: 'suggested',
                  },
                })
              }
            />
          ) : (
            <SuggestForm
              request={request}
              onChange={patch => setRequest(r => ({ ...r, ...patch }))}
              workouts={workouts}
              selectedWorkout={selectedWorkout}
              onSelectWorkout={selectWorkout}
              startPicker={
                <StartPicker
                  places={places}
                  selected={place}
                  customStart={customStart}
                  picking={tapFor === 'start'}
                  onSelect={p => {
                    setPlaceId(p.id);
                    setCustomStart(null);
                    setTapFor(null);
                    refit();
                  }}
                  onPickOnMap={() => {
                    setTapFor('start');
                    setSnap('peek');
                  }}
                  onAdd={() => setTapFor('place')}
                  onChanged={() => reloadPlaces()}
                />
              }
            />
          )
        ) : mode === 'draw' ? (
          <DrawPanel
            sport={drawing.sport}
            onSport={sport => setDrawing(d => ({ ...d, sport }))}
            editingName={editing?.name ?? null}
            pointCount={waypoints.length}
            error={snapError}
            onClear={() => {
              setWaypoints([]);
              setEditing(null);
            }}
            onCloseLoop={() => setWaypoints(w => [...w, w[0]])}
          />
        ) : (
          <SavedPanel
            routes={savedData?.routes ?? null}
            loadFailed={savedFailed}
            onRetry={() => reloadSaved()}
            selectedId={selectedSaved}
            editable={(savedGeometry?.waypoints?.length ?? 0) >= 2}
            deleteFailed={deleteFailed}
            onSelect={selectSaved}
            onEdit={r =>
              savedGeometry?.waypoints &&
              openInEditor(
                savedGeometry.waypoints,
                { geojson: savedGeometry.geojson, distanceMeters: r.distance_meters, ascentMeters: r.ascent_meters ?? 0 },
                { sport: r.sport, prefs: drawing.prefs },
                r
              )
            }
            onDelete={deleteSaved}
          />
        )}
      </BottomSheet>

      {draft && <SaveRouteSheet draft={draft} onClose={() => setDraft(null)} onSaved={onSaved} />}
    </div>
  );
}
