import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;

import java.net.URI;
import java.util.HashSet;
import java.util.Set;

final class GuideEntryEdit {
    private static final Set<String> COMMON_FIELDS = Set.of("name", "description", "details", "photos");
    private static final Set<String> CLIMB_FIELDS = Set.of(
        "grade", "gradeSystem", "type", "feature", "start", "line", "lengthMetres", "topoNumber", "locationNote");

    private GuideEntryEdit() {}

    static JsonObject apply(JsonObject entry, JsonObject changes, boolean climb) {
        JsonObject result = new JsonObject();
        for (var field : changes.entrySet()) {
            String key = field.getKey();
            boolean parking = key.equals("parking") && entry.has("sectors");
            if (!parking && !COMMON_FIELDS.contains(key) && !(climb && CLIMB_FIELDS.contains(key))) {
                throw new IllegalArgumentException("This field cannot be edited here: " + key);
            }
            JsonElement value = field.getValue();
            JsonElement validated = switch (key) {
                case "name", "grade", "gradeSystem", "feature" -> new JsonPrimitive(text(value, key, 100, true));
                case "description", "start", "line", "locationNote" -> new JsonPrimitive(text(value, key, 6000, false));
                case "type" -> discipline(value);
                case "lengthMetres", "topoNumber" -> positiveNumber(value, key);
                case "parking" -> parking(value);
                case "details" -> details(value);
                case "photos" -> photos(value, entry.getAsJsonArray("photos"));
                default -> throw new IllegalStateException("Missing validation for " + key);
            };
            result.add(key, validated);
        }
        for (var field : result.entrySet()) {
            if (field.getValue().isJsonNull()) entry.remove(field.getKey());
            else entry.add(field.getKey(), field.getValue());
        }
        return result;
    }

    private static JsonElement parking(JsonElement value) {
        if (value.isJsonNull()) return JsonNull.INSTANCE;
        JsonObject input = object(value, "Parking");
        JsonObject result = new JsonObject();
        result.addProperty("latitude", GuideCatalogue.coordinate(input.get("latitude"), 90));
        result.addProperty("longitude", GuideCatalogue.coordinate(input.get("longitude"), 180));
        result.addProperty("note", text(input.get("note"), "Parking note", 1000, false));
        return result;
    }

    private static JsonElement discipline(JsonElement value) {
        String type = text(value, "Climb type", 10, true);
        if (!Set.of("Boulder", "Sport", "Trad").contains(type)) {
            throw new IllegalArgumentException("Choose Boulder, Sport or Trad.");
        }
        return new JsonPrimitive(type);
    }

    private static JsonElement positiveNumber(JsonElement value, String field) {
        if (value.isJsonNull()) return JsonNull.INSTANCE;
        if (!value.isJsonPrimitive() || !value.getAsJsonPrimitive().isNumber()) {
            throw new IllegalArgumentException(field + " must be a number.");
        }
        double number = value.getAsDouble();
        boolean topo = field.equals("topoNumber");
        if (!Double.isFinite(number) || number <= 0 || (topo && number % 1 != 0)) {
            throw new IllegalArgumentException(topo ? "Topo number must be a positive whole number." : "Length must be positive.");
        }
        return value;
    }

    private static JsonArray details(JsonElement value) {
        JsonArray result = new JsonArray();
        for (JsonElement item : rows(value, "Details")) {
            JsonObject row = object(item, "Detail");
            String label = text(row.get("label"), "Detail label", 100, true);
            String body = text(row.get("text"), "Detail text", 6000, false);
            String url = link(row.get("url"), "Detail link", false);
            if (body.isEmpty() && url.isEmpty()) throw new IllegalArgumentException("Enter text or a link for " + label + ".");
            JsonObject detail = new JsonObject();
            detail.addProperty("label", label);
            detail.addProperty("text", body);
            if (!url.isEmpty()) detail.addProperty("url", url);
            result.add(detail);
        }
        return result;
    }

    private static JsonArray photos(JsonElement value, JsonArray existing) {
        JsonArray result = new JsonArray();
        var sources = new HashSet<String>();
        for (JsonElement item : rows(value, "Photos")) {
            JsonObject row = object(item, "Photo");
            String src = link(row.get("src"), "Photo path or URL", true);
            if (!sources.add(src)) throw new IllegalArgumentException("Each photo needs a unique path or URL.");
            String alt = text(row.get("alt"), "Photo alt text", 300, true);
            String caption = text(row.get("caption"), "Photo caption", 1000, false);
            JsonElement isTopo = row.get("isTopo");
            if (isTopo != null && (!isTopo.isJsonPrimitive() || !isTopo.getAsJsonPrimitive().isBoolean())) {
                throw new IllegalArgumentException("Choose whether the photo has printed topo markings.");
            }
            JsonObject saved = GuideCatalogue.find(existing, "src", src);
            JsonObject photo = saved == null ? new JsonObject() : saved.deepCopy();
            photo.addProperty("src", src);
            photo.addProperty("alt", alt);
            if (caption.isEmpty()) photo.remove("caption");
            else photo.addProperty("caption", caption);
            if (isTopo != null && isTopo.getAsBoolean()) photo.addProperty("isTopo", true);
            else photo.remove("isTopo");
            result.add(photo);
        }
        return result;
    }

    private static JsonArray rows(JsonElement value, String field) {
        if (!value.isJsonArray()) throw new IllegalArgumentException(field + " must be a list.");
        return value.getAsJsonArray();
    }

    private static JsonObject object(JsonElement value, String field) {
        if (!value.isJsonObject()) throw new IllegalArgumentException(field + " must be an object.");
        return value.getAsJsonObject();
    }

    private static String text(JsonElement value, String label, int limit, boolean required) {
        if (value != null && (!value.isJsonPrimitive() || !value.getAsJsonPrimitive().isString())) {
            throw new IllegalArgumentException(label + " must be text.");
        }
        String result = value == null ? "" : value.getAsString().strip();
        if (required && result.isEmpty()) throw new IllegalArgumentException(label + " is required.");
        if (result.length() > limit) throw new IllegalArgumentException(label + " must be " + limit + " characters or fewer.");
        return result;
    }

    private static String link(JsonElement value, String label, boolean required) {
        String result = text(value, label, 2048, required);
        if (result.isEmpty()) return result;
        try {
            URI url = URI.create(result);
            String scheme = url.getScheme();
            if (scheme == null && result.startsWith("/") && !result.startsWith("//")) return result;
            if (("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) && url.getHost() != null) return result;
        } catch (IllegalArgumentException ignored) {
            // Report the same field error for malformed and unsupported URLs.
        }
        throw new IllegalArgumentException(label + " must be an HTTP(S) URL or a path beginning with /.");
    }
}
