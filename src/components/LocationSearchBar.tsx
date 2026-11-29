import React, { useEffect, useId, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { apiClient } from '../services/apiClient.ts';
import type { GeoLocation } from '../shared/types.ts';

interface LocationSearchBarProps {
  selectedLocation: GeoLocation;
  presets: GeoLocation[];
  onSelectLocation: (loc: GeoLocation) => void;
}

export const LocationSearchBar: React.FC<LocationSearchBarProps> = ({
  selectedLocation,
  presets,
  onSelectLocation,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoLocation[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [geoLoading, setGeoLoading] = useState(false);

  const listboxId = useId();
  const inputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced search (300ms) to minimize upstream calls
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setError(null);
      try {
        const res = await apiClient.searchLocations(trimmed, controller.signal);
        setResults(res.results);
        setActiveIndex(res.results.length > 0 ? 0 : -1);
        setIsOpen(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to search locations right now.');
        setResults([]);
        setIsOpen(true);
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleChoose = (loc: GeoLocation) => {
    onSelectLocation(loc);
    setQuery('');
    setResults([]);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      handleChoose(results[activeIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const handleUseGeolocation = () => {
    if (!('geolocation' in navigator)) {
      setError('Browser geolocation is not available on this device.');
      return;
    }
    setGeoLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        onSelectLocation({
          id: `geo-${pos.coords.latitude.toFixed(3)}-${pos.coords.longitude.toFixed(3)}`,
          name: 'Current Location',
          country: `${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
          countryCode: '',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        });
      },
      () => {
        setGeoLoading(false);
        setError('Location permission denied or unavailable. Search by city name instead.');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="space-y-3" ref={containerRef}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor={inputId} className="sr-only">
            Search city or region for air quality
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim().length >= 2) setIsOpen(true);
            }}
            onFocus={() => {
              if (results.length > 0 || error) setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search any city worldwide (e.g., Delhi, Lahore, London, Warsaw)..."
            className="w-full rounded-lg border border-zinc-200 bg-white py-2.5 pl-10 pr-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          {isSearching && (
            <Loader2
              className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-teal-600"
              aria-hidden="true"
            />
          )}
          {!isSearching && query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setIsOpen(false);
                setError(null);
              }}
              aria-label="Clear location search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {isOpen && (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Matching locations"
              className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
            >
              {error ? (
                <p role="alert" className="px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
                  {error}
                </p>
              ) : results.length === 0 && !isSearching ? (
                <p className="px-4 py-3 text-sm text-zinc-500 dark:text-zinc-400">
                  No matching cities found for &ldquo;{query.trim()}&rdquo;. Try another spelling or select a preset below.
                </p>
              ) : (
                <ul className="max-h-64 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
                  {results.map((loc, idx) => (
                    <li
                      key={loc.id}
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      aria-selected={idx === activeIndex}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleChoose(loc)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors ${
                        idx === activeIndex
                          ? 'bg-teal-50 text-teal-950 dark:bg-teal-950/60 dark:text-teal-100'
                          : 'text-zinc-800 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/70'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                        <span className="font-medium">{loc.name}</span>
                        {loc.admin1 && (
                          <span className="text-zinc-500 dark:text-zinc-400">
                            , {loc.admin1}
                          </span>
                        )}
                        <span className="text-zinc-500 dark:text-zinc-400">
                          · {loc.country}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
                        {loc.latitude.toFixed(2)}, {loc.longitude.toFixed(2)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseGeolocation}
          disabled={geoLoading}
          className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {geoLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Crosshair className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          )}
          Use my location
        </button>
      </div>

      {/* Quick preset city buttons (interactive filter controls) */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick city presets">
        <span className="mr-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Quick switch:
        </span>
        {presets.map((city) => {
          const active =
            city.name.toLowerCase() === selectedLocation.name.toLowerCase() &&
            Math.abs(city.latitude - selectedLocation.latitude) < 0.2;
          return (
            <button
              key={city.id}
              type="button"
              onClick={() => handleChoose(city)}
              aria-pressed={active}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {city.name}
            </button>
          );
        })}
      </div>
    </div>
  );
};
