import type { Dispatch } from 'react';
import { MAX_DEVICES } from '../../domain/types';
import { deviceNames } from '../../i18n';
import { useI18n } from '../../i18n/LanguageProvider';
import { deviceKindLabel } from '../format';
import { nextFreePosition } from '../geometry';
import type { LabAction, LabState } from '../labReducer';
// Palette data lives in a plain module, so this one only exports components (Fast Refresh).
import { PALETTE_ABOUT, PALETTE_KINDS, PALETTE_MIME } from '../palette';
import { DeviceGlyph } from './DeviceGlyph';

export interface DevicePaletteProps {
  state: LabState;
  dispatch: Dispatch<LabAction>;
  /** True while an animation runs: adding devices is disabled (S23). */
  busy: boolean;
  /** Device being dragged on the canvas: the palette becomes the trash zone (S11). */
  draggingId: string | null;
}

/**
 * The palette of the artboard 05 (D45): «Añadir», one button per kind with its label, and a
 * line under it saying what the device is for. The disabled router says «Ya hay uno» instead
 * of the old red note, which the spec retired.
 *
 * The line is the accessible description of the button and not part of its name, so the
 * student still hears «Portátil, Cable o WiFi» with one gesture (D45, S90).
 */
export function DevicePalette({ state, dispatch, busy, draggingId }: DevicePaletteProps) {
  const { t, lang } = useI18n();
  const routerTaken = state.lab.router !== null;
  // The Internet node never counts: the cap is the same one a case payload can carry (D29).
  const userDevices = state.lab.devices.filter((device) => device.kind !== 'internet').length;
  const full = userDevices >= MAX_DEVICES;
  const trash = draggingId !== null;

  /** What the line under the label says: the use of the device, or that the router is taken. */
  function aboutOf(kind: (typeof PALETTE_KINDS)[number]): string | null {
    if (kind === 'router' && routerTaken) return t('palette.taken');
    const key = PALETTE_ABOUT[kind];
    return key === null ? null : t(key);
  }

  return (
    <aside
      className={`palette${trash ? ' palette--trash' : ''}`}
      aria-label={t('palette.label')}
      data-drop="trash"
    >
      <h2 className="zone__title">{t('palette.title')}</h2>
      <ul className="palette__list">
        {PALETTE_KINDS.map((kind) => {
          const disabled = busy || full || (kind === 'router' && routerTaken);
          const about = aboutOf(kind);
          const aboutId = `palette-about-${kind}`;
          return (
            <li key={kind}>
              <button
                type="button"
                className="palette__button"
                disabled={disabled}
                draggable={!disabled}
                // The label is the accessible name and the line under it is the description:
                // a screen reader hears «Portátil, Cable o WiFi» in one gesture (D45, S90).
                aria-label={deviceKindLabel(lang, kind)}
                aria-describedby={about === null ? undefined : aboutId}
                onDragStart={(event) => {
                  event.dataTransfer.setData(PALETTE_MIME, kind);
                  event.dataTransfer.setData('text/plain', kind);
                  event.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() =>
                  dispatch({
                    type: 'add-device',
                    kind,
                    position: nextFreePosition(state.lab),
                    // The device is born with the names of the language on screen (D44).
                    names: deviceNames(lang),
                  })
                }
              >
                <DeviceGlyph kind={kind} size={26} />
                <span className="palette__label">{deviceKindLabel(lang, kind)}</span>
                {about === null ? null : (
                  <span className="palette__about" id={aboutId}>
                    {about}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {full ? <p className="palette__note">{t('palette.full', { max: userDevices })}</p> : null}
      {trash ? (
        <p className="palette__hint palette__hint--trash">{t('palette.trashHint')}</p>
      ) : (
        <p className="palette__hint">{t('palette.hint')}</p>
      )}
    </aside>
  );
}
