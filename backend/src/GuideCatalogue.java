import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.Strictness;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

final class GuideCatalogue {
    private static final Gson JSON = new GsonBuilder()
        .setStrictness(Strictness.STRICT)
        .setPrettyPrinting()
        .disableHtmlEscaping()
        .serializeNulls()
        .create();

    private final Path file;
    private static final String[] ENTRY_CHILDREN = { "crags", "sectors", "climbs" };

    GuideCatalogue(Path file) throws IOException {
        this.file = file.toRealPath();
    }

    byte[] read() throws IOException {
        return Files.readAllBytes(file);
    }

    synchronized JsonObject saveTopo(JsonObject request) throws IOException {
        if (request == null || !request.has("entryIds") || !request.get("entryIds").isJsonArray()
            || !request.has("points") || !request.get("points").isJsonArray()) {
            throw new IllegalArgumentException("Choose a photo and draw a line before saving.");
        }

        JsonArray ids = entryIds(request);
        String src = string(request.get("photoSrc"));
        if (src.isBlank()) {
            throw new IllegalArgumentException("The photo reference is invalid.");
        }

        JsonArray points = request.getAsJsonArray("points");
        if (points.size() < 2 || points.size() > 512) {
            throw new IllegalArgumentException("A topo needs between 2 and 512 points.");
        }
        for (JsonElement point : points) {
            if (!point.isJsonArray() || point.getAsJsonArray().size() != 2) {
                throw new IllegalArgumentException("Each point needs an x and y coordinate.");
            }
            for (JsonElement coordinate : point.getAsJsonArray()) {
                if (!coordinate.isJsonPrimitive() || !coordinate.getAsJsonPrimitive().isNumber()) {
                    throw new IllegalArgumentException("Topo coordinates must be numbers.");
                }
                double value = coordinate.getAsDouble();
                if (!Double.isFinite(value) || value < 0 || value > 1) {
                    throw new IllegalArgumentException("Topo coordinates must be between 0 and 1.");
                }
            }
        }

        JsonObject guide = parseRequest(Files.readString(file));
        JsonObject entry = findEntry(guide, ids, rockId(request, ids));
        if (entry == null) return null;

        JsonObject photo = find(entry.getAsJsonArray("photos"), "src", src);
        if (photo == null) return null;

        JsonObject topo = new JsonObject();
        topo.addProperty("draft", true);
        topo.add("points", points);
        photo.add("topo", topo);

        write(guide);
        return topo;
    }

    private static JsonArray entryIds(JsonObject request) {
        JsonElement path = request == null ? null : request.get("entryIds");
        if (path == null || !path.isJsonArray()) throw new IllegalArgumentException("Choose an entry to edit.");
        JsonArray ids = path.getAsJsonArray();
        if (ids.isEmpty() || ids.size() > ENTRY_CHILDREN.length) {
            throw new IllegalArgumentException("Choose a crag, sector or climb to edit.");
        }
        for (JsonElement id : ids) {
            if (string(id).isBlank()) throw new IllegalArgumentException("The entry reference is invalid.");
        }

        return ids;
    }

    private static String rockId(JsonObject request, JsonArray ids) {
        if (!request.has("rockId")) return "";
        String id = string(request.get("rockId"));
        if (id.isBlank() || ids.size() != 2) {
            throw new IllegalArgumentException("Choose a boulder in a sector.");
        }
        return id;
    }

    synchronized JsonObject saveEntry(JsonObject request) throws IOException {
        JsonArray ids = entryIds(request);
        String rockId = rockId(request, ids);
        JsonElement changes = request.get("changes");
        if (changes == null || !changes.isJsonObject() || changes.getAsJsonObject().isEmpty()) {
            throw new IllegalArgumentException("Enter changes before saving.");
        }
        JsonObject guide = parseRequest(Files.readString(file));
        JsonObject entry = findEntry(guide, ids, rockId);
        if (entry == null) return null;

        JsonObject result = GuideEntryEdit.apply(entry, changes.getAsJsonObject(), ids.size() == 3);
        write(guide);
        return result;
    }

    synchronized JsonObject saveLocation(JsonObject request) throws IOException {
        JsonArray ids = entryIds(request);
        double latitude = coordinate(request.get("latitude"), 90);
        double longitude = coordinate(request.get("longitude"), 180);
        JsonObject guide = parseRequest(Files.readString(file));
        JsonObject entry = findEntry(guide, ids, rockId(request, ids));
        if (entry == null) return null;

        entry.addProperty("latitude", latitude);
        entry.addProperty("longitude", longitude);
        entry.remove("locationPrecision");
        entry.remove("locationNote");
        write(guide);

        JsonObject result = new JsonObject();
        result.addProperty("latitude", latitude);
        result.addProperty("longitude", longitude);
        return result;
    }

    synchronized JsonObject saveOutline(JsonObject request) throws IOException {
        String cragId = request == null ? "" : string(request.get("cragId"));
        if (cragId.isBlank()) throw new IllegalArgumentException("Choose a crag first.");
        String sectorId = string(request.get("sectorId"));
        String kind = string(request.get("kind"));
        if (!kind.equals("area") && !(kind.equals("rock") && !sectorId.isBlank())) {
            throw new IllegalArgumentException("Choose an area outline or a rock in a sector.");
        }
        JsonObject outline = polygon(request.get("points"));
        JsonObject guide = parseRequest(Files.readString(file));
        JsonObject crag = find(guide.getAsJsonArray("crags"), "id", cragId);
        if (crag == null) return null;
        JsonObject entry = sectorId.isBlank() ? crag : find(crag.getAsJsonArray("sectors"), "id", sectorId);
        if (entry == null) return null;

        JsonObject result = new JsonObject();
        if (kind.equals("area")) {
            entry.add("outline", outline);
            result.add("outline", outline);
        } else {
            String name = string(request.get("name")).strip();
            if (name.isBlank() || name.length() > 100) throw new IllegalArgumentException("Enter a rock name up to 100 characters.");
            String rockId = string(request.get("rockId"));
            JsonArray rocks = entry.getAsJsonArray("rocks");
            if (rocks == null) {
                rocks = new JsonArray();
                entry.add("rocks", rocks);
            }
            JsonObject rock;
            if (rockId.isBlank()) {
                rock = new JsonObject();
                rock.addProperty("id", "rock-" + UUID.randomUUID());
                rocks.add(rock);
            } else {
                rock = find(rocks, "id", rockId);
                if (rock == null) return null;
            }
            rock.addProperty("name", name);
            rock.add("outline", outline);
            result.add("rock", rock);
        }
        write(guide);
        return result;
    }

    private static JsonObject polygon(JsonElement points) {
        if (points == null || !points.isJsonArray()) throw new IllegalArgumentException("Draw an outline before saving.");
        JsonArray input = points.getAsJsonArray();
        if (input.size() < 3 || input.size() > 512) {
            throw new IllegalArgumentException("An outline needs between 3 and 512 points.");
        }

        JsonArray ring = new JsonArray();
        var seen = new HashSet<List<Double>>();
        for (JsonElement point : input) {
            if (!point.isJsonArray() || point.getAsJsonArray().size() != 2) {
                throw new IllegalArgumentException("Each point needs a longitude and latitude.");
            }
            JsonArray pair = point.getAsJsonArray();
            double longitude = coordinate(pair.get(0), 180);
            double latitude = coordinate(pair.get(1), 90);
            if (!seen.add(List.of(longitude, latitude))) throw new IllegalArgumentException("Each corner must be distinct.");
            ring.add(pair);
        }
        ring.add(ring.get(0));
        double originX = ring.get(0).getAsJsonArray().get(0).getAsDouble();
        double originY = ring.get(0).getAsJsonArray().get(1).getAsDouble();
        double area = 0;
        for (int index = 0; index < input.size(); index++) {
            JsonArray first = ring.get(index).getAsJsonArray();
            JsonArray second = ring.get(index + 1).getAsJsonArray();
            area += (first.get(0).getAsDouble() - originX) * (second.get(1).getAsDouble() - originY)
                - (second.get(0).getAsDouble() - originX) * (first.get(1).getAsDouble() - originY);
        }
        if (Math.abs(area) < 1e-14) throw new IllegalArgumentException("The outline must enclose an area.");

        JsonObject geometry = new JsonObject();
        geometry.addProperty("type", "Polygon");
        JsonArray rings = new JsonArray();
        if (area < 0) {
            JsonArray reversed = new JsonArray();
            for (int i = ring.size() - 1; i >= 0; i--) reversed.add(ring.get(i));
            ring = reversed;
        }
        rings.add(ring);
        geometry.add("coordinates", rings);
        return geometry;
    }

    private static double coordinate(JsonElement input, int limit) {
        if (input == null || !input.isJsonPrimitive() || !input.getAsJsonPrimitive().isNumber()) {
            throw new IllegalArgumentException("Map coordinates must be numbers.");
        }
        double value = input.getAsDouble();
        if (!Double.isFinite(value) || Math.abs(value) > limit) {
            throw new IllegalArgumentException("A map coordinate is out of range.");
        }
        return value;
    }

    private void write(JsonObject guide) throws IOException {
        Path temporary = Files.createTempFile(file.getParent(), ".guide-", ".json");
        try {
            Files.writeString(temporary, JSON.toJson(guide) + "\n");
            if (file.getFileSystem().supportedFileAttributeViews().contains("posix")) {
                Files.setPosixFilePermissions(temporary, Files.getPosixFilePermissions(file));
            }
            Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    static JsonObject parseRequest(String body) {
        return JSON.fromJson(body, JsonObject.class);
    }

    static String error(String message) {
        JsonObject body = new JsonObject();
        body.addProperty("error", message);
        return body.toString();
    }

    static JsonObject find(JsonArray entries, String key, String value) {
        if (entries == null) return null;
        for (JsonElement item : entries) {
            JsonObject entry = item.getAsJsonObject();
            if (value.equals(string(entry.get(key)))) return entry;
        }
        return null;
    }

    private static JsonObject findEntry(JsonObject guide, JsonArray ids, String rockId) {
        JsonObject entry = guide;
        for (int index = 0; index < ids.size(); index++) {
            entry = find(entry.getAsJsonArray(ENTRY_CHILDREN[index]), "id", string(ids.get(index)));
            if (entry == null) return null;
        }
        return rockId.isEmpty() ? entry : find(entry.getAsJsonArray("rocks"), "id", rockId);
    }

    private static String string(JsonElement value) {
        return value != null && value.isJsonPrimitive() && value.getAsJsonPrimitive().isString()
            ? value.getAsString() : "";
    }
}
