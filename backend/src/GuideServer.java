import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.Executors;

public final class GuideServer {
    private static final Map<String, String> TYPES = Map.of(
        "html", "text/html; charset=utf-8",
        "js", "text/javascript; charset=utf-8",
        "css", "text/css; charset=utf-8",
        "svg", "image/svg+xml",
        "jpeg", "image/jpeg",
        "jpg", "image/jpeg",
        "png", "image/png",
        "webp", "image/webp",
        "avif", "image/avif",
        "woff2", "font/woff2"
    );
    private static final String JSON = "application/json; charset=utf-8";

    public static void main(String[] args) throws IOException {
        String host = System.getenv().getOrDefault("HOST", "127.0.0.1");
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        Path assets = Path.of(System.getenv().getOrDefault("WEB_ROOT", "frontend/dist"))
            .toAbsolutePath().normalize();
        var guide = new GuideCatalogue(Path.of(
            System.getenv().getOrDefault("GUIDE_FILE", "backend/data/wicklow.json")));
        guide.read();

        HttpServer server = HttpServer.create(new InetSocketAddress(host, port), 0);
        boolean topoEditing = server.getAddress().getAddress().isLoopbackAddress()
            && Boolean.parseBoolean(System.getenv("TOPO_EDIT"));
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.createContext("/", exchange -> {
            try (exchange) {
                handle(exchange, assets, guide, topoEditing);
            }
        });
        server.start();
        System.out.printf("Wicklow Climbing listening on http://%s:%d%n", host, port);
    }

    private static void handle(HttpExchange exchange, Path assets, GuideCatalogue guide, boolean topoEditing) throws IOException {
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        String path = exchange.getRequestURI().getPath();
        if (exchange.getRequestMethod().equals("POST")
            && (path.equals("/api/topos") || path.equals("/api/outlines")
                || path.equals("/api/locations") || path.equals("/api/entries"))) {
            saveGuideEdit(exchange, guide, topoEditing, path);
            return;
        }
        if (!exchange.getRequestMethod().equals("GET") && !exchange.getRequestMethod().equals("HEAD")) {
            exchange.getResponseHeaders().set("Allow", "GET, HEAD");
            json(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }

        switch (path) {
            case "/api/health" -> json(exchange, 200, "{\"status\":\"ok\"}");
            case "/api/guide" -> send(exchange, 200, JSON, guide.read());
            case "/api/topos" -> json(exchange, 200, "{\"writable\":" + (topoEditing && isLocalHost(exchange)) + "}");
            default -> {
                if (path.equals("/api") || path.startsWith("/api/")) {
                    json(exchange, 404, "{\"error\":\"Not found\"}");
                    return;
                }

                Path file = assets.resolve(path.equals("/") ? "index.html" : path.substring(1)).normalize();
                if (!file.startsWith(assets) || !Files.isRegularFile(file)) {
                    json(exchange, 404, "{\"error\":\"Not found\"}");
                    return;
                }

                String name = file.getFileName().toString();
                String extension = name.substring(name.lastIndexOf('.') + 1);
                String type = TYPES.getOrDefault(extension, "application/octet-stream");
                if (path.startsWith("/assets/")) {
                    exchange.getResponseHeaders().set("Cache-Control", "public, max-age=31536000, immutable");
                }
                send(exchange, 200, type, Files.readAllBytes(file));
            }
        }
    }

    private static void saveGuideEdit(HttpExchange exchange, GuideCatalogue guide, boolean topoEditing, String path) throws IOException {
        if (!topoEditing || !isLocalHost(exchange) || !hasMatchingOrigin(exchange)) {
            json(exchange, 403, GuideCatalogue.error("Saving is available on the local guide."));
            return;
        }

        String contentType = exchange.getRequestHeaders().getFirst("Content-Type");
        if (contentType == null || !contentType.split(";", 2)[0].trim().equalsIgnoreCase("application/json")) {
            json(exchange, 415, GuideCatalogue.error("Send the edit as JSON."));
            return;
        }

        byte[] body = exchange.getRequestBody().readNBytes(32769);
        if (body.length > 32768) {
            json(exchange, 413, GuideCatalogue.error("The edit is too large."));
            return;
        }

        JsonObject request;
        try {
            request = GuideCatalogue.parseRequest(new String(body, StandardCharsets.UTF_8));
        } catch (JsonParseException e) {
            json(exchange, 400, GuideCatalogue.error("The edit JSON is invalid."));
            return;
        }

        try {
            JsonObject result = switch (path) {
                case "/api/outlines" -> guide.saveOutline(request);
                case "/api/locations" -> guide.saveLocation(request);
                case "/api/entries" -> guide.saveEntry(request);
                default -> guide.saveTopo(request);
            };
            if (result == null) json(exchange, 404, GuideCatalogue.error("The entry is no longer in the catalogue."));
            else json(exchange, 200, result.toString());
        } catch (IllegalArgumentException e) {
            json(exchange, 400, GuideCatalogue.error(e.getMessage()));
        } catch (IOException | JsonParseException e) {
            System.err.println("Could not save guide edit: " + e.getMessage());
            json(exchange, 500, GuideCatalogue.error("Could not save to the catalogue. Check the local file and try again."));
        }
    }

    private static boolean isLocalHost(HttpExchange exchange) {
        String host = exchange.getRequestHeaders().getFirst("Host");
        return exchange.getRemoteAddress().getAddress().isLoopbackAddress()
            && host != null && host.matches("(?i)(localhost|127\\.0\\.0\\.1|\\[::1\\])(:[0-9]+)?");
    }

    private static boolean hasMatchingOrigin(HttpExchange exchange) {
        String origin = exchange.getRequestHeaders().getFirst("Origin");
        if (origin == null) return false;
        try {
            URI uri = URI.create(origin);
            return ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))
                && exchange.getRequestHeaders().getFirst("Host").equalsIgnoreCase(uri.getRawAuthority());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static void json(HttpExchange exchange, int status, String body) throws IOException {
        send(exchange, status, JSON, body.getBytes(StandardCharsets.UTF_8));
    }

    private static void send(HttpExchange exchange, int status, String type, byte[] body) throws IOException {
        var headers = exchange.getResponseHeaders();
        headers.set("Content-Type", type);
        if (!headers.containsKey("Cache-Control")) headers.set("Cache-Control", "no-cache");

        if (exchange.getRequestMethod().equals("HEAD")) {
            headers.set("Content-Length", Integer.toString(body.length));
            exchange.sendResponseHeaders(status, -1);
            return;
        }

        exchange.sendResponseHeaders(status, body.length);
        exchange.getResponseBody().write(body);
    }
}
