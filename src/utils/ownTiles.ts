import maplibregl from 'maplibre-gl';

/**
 * Base map pictures cut to a telecaller's own districts, so that nothing else of the country is on their map.
 * An address looks like own://<z>/<x>/<y>/<shape number>/<address of the full picture>.
 */
type Ring = [number, number][];
interface OwnShape {
  rings: Ring[];
  /** West, north, east, south; the whole world is 0 to 1 */
  box: [number, number, number, number];
}

const PROTOCOL = 'own';
const SIZE = 256;
const shapes = new Map<number, Promise<OwnShape[]>>();
let lastShape = 0;

const toWorld = ([lng, lat]: [number, number]): [number, number] => {
  const sin = Math.sin((lat * Math.PI) / 180);
  return [lng / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
};

function toShape(geometry: any): OwnShape[] {
  const polygons: Ring[][] =
    geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  return polygons.map((polygon) => {
    const rings = polygon.map((ring) => ring.map(toWorld));
    const xs = rings[0].map((p) => p[0]);
    const ys = rings[0].map((p) => p[1]);
    return { rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
}

async function drawTile(url: string, signal: AbortSignal): Promise<ImageBitmap> {
  const [, z, x, y, id, address] = url.match(/^own:\/\/(\d+)\/(\d+)\/(\d+)\/(\d+)\/(.+)$/) || [];
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const scale = 2 ** Number(z);
  const margin = 2 / SIZE;
  const inTile = ((await shapes.get(Number(id))) || []).filter(
    ({ box }) =>
      box[2] * scale > Number(x) - margin &&
      box[0] * scale < Number(x) + 1 + margin &&
      box[3] * scale > Number(y) - margin &&
      box[1] * scale < Number(y) + 1 + margin
  );
  // Tiles without an own district are not even asked for
  if (inTile.length > 0) {
    const res = await fetch(address, { signal });
    if (!res.ok) throw new Error(`Map picture ${res.status}`);
    const picture = await createImageBitmap(await res.blob());
    const pen = canvas.getContext('2d')!;
    pen.beginPath();
    inTile.forEach(({ rings }) =>
      rings.forEach((ring) => {
        ring.forEach(([px, py], i) => {
          const at: [number, number] = [(px * scale - Number(x)) * SIZE, (py * scale - Number(y)) * SIZE];
          if (i === 0) pen.moveTo(...at);
          else pen.lineTo(...at);
        });
        pen.closePath();
      })
    );
    pen.fill('evenodd');
    // The border between two districts would otherwise show as a hairline
    pen.lineWidth = 1.5;
    pen.stroke();
    pen.globalCompositeOperation = 'source-in';
    pen.drawImage(picture, 0, 0, SIZE, SIZE);
  }
  return createImageBitmap(canvas);
}

/** Registers the outlines to cut to. They may still be loading. Returns the number that `ownTile` needs. */
export function setOwnShapes(geometries: Promise<any[]>): number {
  if (lastShape === 0) {
    maplibregl.addProtocol(PROTOCOL, async (request, abort) => ({ data: await drawTile(request.url, abort.signal) }));
  }
  shapes.clear();
  lastShape += 1;
  shapes.set(
    lastShape,
    geometries.then((list) => list.flatMap(toShape))
  );
  return lastShape;
}

export const ownTile = (shape: number, address: string) => `${PROTOCOL}://{z}/{x}/{y}/${shape}/${address}`;
