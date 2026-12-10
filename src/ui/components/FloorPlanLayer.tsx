import type { ReactNode } from 'react';
import { useI18n } from '../../i18n/LanguageProvider';
import type { Wall } from '../../domain/types';
import {
  ROOM_NAME_FONT,
  roomNamePosition,
  type FloorPlan,
  type FloorPlanRect,
  type FurnitureKind,
} from '../floorPlans';

/**
 * The decorative plan of a project level (D85): the rooms with their names and the furniture,
 * drawn on the canvas behind the cables and the devices.
 *
 * It is one `<g>` with `pointer-events="none"` and `aria-hidden="true"`, and nothing inside it
 * is a role, a tab stop or a title: it is a drawing of a house, it takes no press and it says
 * nothing a reader of the screen would miss, because nothing here is information — the devices,
 * the cables and the coverage circles are (S106).
 */

/** Radius of the corners of a room and of a piece of furniture, in viewBox units. */
const ROOM_RADIUS = 10;
const FURNITURE_RADIUS = 6;

export function FloorPlanLayer({ plan }: { plan: FloorPlan }) {
  const { t } = useI18n();

  return (
    <g className="floor-plan" pointerEvents="none" aria-hidden="true">
      {plan.rooms.map((room) => {
        // T5 of S125: the name sits in the corner the room declares, the top-left one by default.
        const name = roomNamePosition(room);
        return (
          <g key={room.id} className="floor-plan__room" data-room={room.id}>
            <rect className="floor-plan__room-area" {...room.rect} rx={ROOM_RADIUS} />
            <text
              className="floor-plan__room-name"
              x={name.x}
              y={name.y}
              fontSize={ROOM_NAME_FONT}
              textAnchor={name.textAnchor}
            >
              {t(room.name)}
            </text>
          </g>
        );
      })}

      {plan.furniture.map((piece, index) => (
        <g
          key={`${piece.kind}-${index}`}
          className="floor-plan__furniture"
          data-furniture={piece.kind}
        >
          <rect
            className="floor-plan__furniture-body"
            {...piece.rect}
            rx={piece.kind === 'table' ? Math.min(piece.rect.width, piece.rect.height) / 2 : FURNITURE_RADIUS}
          />
          {detailOf(piece.kind, piece.rect)}
        </g>
      ))}
    </g>
  );
}

/**
 * The walls of a lab (D101, D105): solid lines of the plan, drawn right after the decorative
 * rooms of D85 and before the cables, so a wall is under everything that carries the exercise.
 *
 * They are the only thing of the plan that is not decoration — they take the reach away from
 * the WiFi — but they are drawn like the rest: one `<g>` with `pointer-events="none"` and
 * `aria-hidden="true"`, and nothing inside it with a role, a tab stop or a title. The student
 * cannot create, move or delete a wall, so there is nothing here to announce (D101).
 */
export function WallsLayer({ walls }: { walls: readonly Wall[] }) {
  if (walls.length === 0) return null;

  return (
    <g className="walls" pointerEvents="none" aria-hidden="true">
      {walls.map((wall, index) => (
        <line
          key={`wall-${index}`}
          className="wall"
          x1={wall.x1}
          y1={wall.y1}
          x2={wall.x2}
          y2={wall.y2}
        />
      ))}
    </g>
  );
}

/**
 * The one line or shape that tells a piece of furniture from its silhouette: a pillow on the
 * bed, the edge of the bathtub, the foliage of the tree. Every kind has a body; this is the
 * detail, and `null` is a legitimate answer (a table is a table).
 */
function detailOf(kind: FurnitureKind, { x, y, width, height }: FloorPlanRect): ReactNode {
  switch (kind) {
    case 'sofa':
      return (
        <line
          className="floor-plan__furniture-detail"
          x1={x + 8}
          y1={y + height * 0.3}
          x2={x + width - 8}
          y2={y + height * 0.3}
        />
      );
    case 'bed':
      return (
        <rect
          className="floor-plan__furniture-detail"
          x={x + 8}
          y={y + 8}
          width={width * 0.32}
          height={height * 0.26}
          rx={4}
        />
      );
    case 'bathtub':
      return (
        <rect
          className="floor-plan__furniture-detail"
          x={x + 8}
          y={y + 8}
          width={width - 16}
          height={height - 16}
          rx={8}
        />
      );
    case 'tree':
      return (
        <circle
          className="floor-plan__furniture-detail"
          cx={x + width / 2}
          cy={y + height / 2}
          r={Math.min(width, height) / 2 - 8}
        />
      );
    case 'desk':
      return (
        <line
          className="floor-plan__furniture-detail"
          x1={x + 8}
          y1={y + height - 12}
          x2={x + width - 8}
          y2={y + height - 12}
        />
      );
    case 'table':
    case 'counter':
      return null;
  }
}
