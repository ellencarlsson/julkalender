"""Draws the door 17 pixel-art map of Jönköping and its walkable mask from OpenStreetMap data.

Usage: python3 tools/make-walkmap.py <overpass.json> images/door-17/map.png images/door-17/walk.png

The Overpass query that made the data (bbox south, west, north, east = 57.764, 14.140, 57.791, 14.210):
  way[highway], way[building], way/relation[natural=water], way[leisure~park|garden|pitch|playground],
  way[landuse~grass|forest|meadow|recreation_ground|cemetery], way[natural~wood|scrub|beach|sand],
  way[railway=rail], way[waterway]; out body; >; out skel qt;
"""
import json
import math
import random
import sys

from PIL import Image, ImageDraw

SOUTH, WEST, NORTH, EAST = 57.764, 14.140, 57.791, 14.210
METERS_PER_PIXEL = 1
NOISE_BLOCK = 3
EARTH_METERS_PER_DEGREE = 111320

GROUND = (196, 186, 150)
GRASS = (112, 160, 82)
FOREST = (72, 120, 64)
SAND = (226, 206, 150)
WATER = (64, 120, 184)
ROAD = (150, 150, 156)
PATH = (214, 196, 150)
RAIL = (110, 96, 86)
ROOFS = [(168, 84, 72), (150, 110, 96), (120, 120, 132), (176, 128, 88), (132, 92, 84)]

ROAD_WIDTHS = {
    "motorway": 21, "trunk": 21, "primary": 18, "secondary": 18, "tertiary": 15, "motorway_link": 12,
    "secondary_link": 12, "tertiary_link": 12, "unclassified": 12, "residential": 12, "living_street": 12,
    "pedestrian": 12, "service": 9, "track": 6,
}
PATH_TYPES = {"footway", "path", "cycleway", "steps", "corridor", "bridleway"}
GREEN = {("leisure", "park"), ("leisure", "garden"), ("leisure", "playground"), ("leisure", "pitch"),
         ("landuse", "grass"), ("landuse", "meadow"), ("landuse", "recreation_ground"), ("landuse", "cemetery")}
TREES = {("landuse", "forest"), ("natural", "wood"), ("natural", "scrub")}


def map_size():
    width = (EAST - WEST) * math.cos(math.radians((NORTH + SOUTH) / 2)) * EARTH_METERS_PER_DEGREE
    height = (NORTH - SOUTH) * EARTH_METERS_PER_DEGREE
    return round(width / METERS_PER_PIXEL), round(height / METERS_PER_PIXEL)


def project(lat, lon):
    scale = EARTH_METERS_PER_DEGREE / METERS_PER_PIXEL
    x = (lon - WEST) * math.cos(math.radians((NORTH + SOUTH) / 2)) * scale
    return x, (NORTH - lat) * scale


def load(path):
    elements = json.load(open(path, encoding="utf-8"))["elements"]
    nodes = {e["id"]: project(e["lat"], e["lon"]) for e in elements if e["type"] == "node"}
    ways = {e["id"]: e for e in elements if e["type"] == "way"}
    relations = [e for e in elements if e["type"] == "relation"]
    return nodes, ways, relations


def points(way, nodes):
    return [nodes[n] for n in way["nodes"] if n in nodes]


def join_rings(segments):
    """Joins open way segments end to end into closed rings, as multipolygon members are stored.

    Args: segments: lists of node ids. Returns: lists of node ids, each starting and ending on the same node.
    """
    rings, pending = [], [list(s) for s in segments if s]
    while pending:
        ring = pending.pop()
        while ring[0] != ring[-1]:
            match = next((s for s in pending if ring[-1] in (s[0], s[-1])), None)
            if match is None:
                break
            pending.remove(match)
            ring += match[1:] if match[0] == ring[-1] else match[::-1][1:]
        rings.append(ring)
    return rings


def relation_rings(relation, ways, role):
    members = [ways[m["ref"]]["nodes"] for m in relation["members"]
               if m["type"] == "way" and m["role"] == role and m["ref"] in ways]
    return join_rings(members)


def has_tag(way, pairs):
    tags = way.get("tags", {})
    return any(tags.get(key) == value for key, value in pairs)


def fill_areas(draw, ways, nodes, pairs, colour):
    for way in ways.values():
        if has_tag(way, pairs) and len(way["nodes"]) > 2:
            draw.polygon(points(way, nodes), fill=colour)


def draw_water(draw, ways, nodes, relations):
    fill_areas(draw, ways, nodes, {("natural", "water")}, WATER)
    for relation in relations:
        if relation.get("tags", {}).get("natural") != "water":
            continue
        for ring in relation_rings(relation, ways, "outer"):
            draw.polygon([nodes[n] for n in ring if n in nodes], fill=WATER)
        for ring in relation_rings(relation, ways, "inner"):
            draw.polygon([nodes[n] for n in ring if n in nodes], fill=GROUND)


def draw_lines(draw, ways, nodes, width_of, colour):
    for way in ways.values():
        width = width_of(way.get("tags", {}))
        if width and way.get("tags", {}).get("tunnel") != "yes":
            draw.line(points(way, nodes), fill=colour, width=width, joint="curve")


def road_width(tags):
    return ROAD_WIDTHS.get(tags.get("highway"), 0)


def path_width(tags):
    return 6 if tags.get("highway") in PATH_TYPES else 0


def rail_width(tags):
    return 6 if tags.get("railway") == "rail" else 0


def draw_buildings(image, walk, ways, nodes):
    draw, mask, shade = ImageDraw.Draw(image), ImageDraw.Draw(walk), random.Random(17)
    for way in ways.values():
        if "building" not in way.get("tags", {}) or len(way["nodes"]) < 3:
            continue
        outline = points(way, nodes)
        roof = shade.choice(ROOFS)
        draw.polygon([(x, y + 1) for x, y in outline], fill=tuple(c // 2 for c in roof))
        draw.polygon(outline, fill=roof)
        mask.polygon(outline, fill=0)


def draw_streets(draw, ways, nodes, fill=None):
    """Draws rails, paths and roads; with fill, only paths and roads, all in that one colour (for the walk mask)."""
    if fill is None:
        draw_lines(draw, ways, nodes, rail_width, RAIL)
    for width_of, colour in ((path_width, PATH), (road_width, ROAD)):
        draw_lines(draw, ways, nodes, width_of, fill if fill is not None else colour)


def texture(image):
    """Speckles small blocks slightly lighter or darker so flat areas read as pixel art, not vector fills."""
    noise, pixels = random.Random(9), image.load()
    for top in range(0, image.height, NOISE_BLOCK):
        for left in range(0, image.width, NOISE_BLOCK):
            delta = noise.choice((-10, 0, 0, 0, 8))
            for y in range(top, min(top + NOISE_BLOCK, image.height)):
                for x in range(left, min(left + NOISE_BLOCK, image.width)):
                    pixels[x, y] = tuple(max(0, min(255, c + delta)) for c in pixels[x, y])


def blocked_mask(image):
    walk = Image.new("L", image.size, 255)
    source, target = image.load(), walk.load()
    for y in range(image.height):
        for x in range(image.width):
            if source[x, y] == WATER:
                target[x, y] = 0
    return walk


def render(data_path):
    nodes, ways, relations = load(data_path)
    image = Image.new("RGB", map_size(), GROUND)
    draw = ImageDraw.Draw(image)
    fill_areas(draw, ways, nodes, GREEN, GRASS)
    fill_areas(draw, ways, nodes, TREES, FOREST)
    fill_areas(draw, ways, nodes, {("natural", "beach"), ("natural", "sand")}, SAND)
    draw_water(draw, ways, nodes, relations)
    walk = blocked_mask(image)
    draw_streets(draw, ways, nodes)
    draw_buildings(image, walk, ways, nodes)
    # Streets stay walkable where a building covers them, so passages and covered streets do not cut the way off.
    draw_streets(ImageDraw.Draw(walk), ways, nodes, fill=255)
    texture(image)
    return image, walk


def main(data_path, map_path, walk_path):
    image, walk = render(data_path)
    image.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(map_path, optimize=True)
    walk.convert("1").save(walk_path, optimize=True)
    print(f"{map_path}: {image.width}x{image.height}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
