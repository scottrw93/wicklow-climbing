import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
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
        "png", "image/png",
        "woff2", "font/woff2"
    );
    private static final String JSON = "application/json; charset=utf-8";

    public static void main(String[] args) throws IOException {
        String host = System.getenv().getOrDefault("HOST", "127.0.0.1");
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        Path assets = Path.of(System.getenv().getOrDefault("WEB_ROOT", "frontend/dist"))
            .toAbsolutePath().normalize();
        byte[] guide = Files.readAllBytes(Path.of(
            System.getenv().getOrDefault("GUIDE_FILE", "backend/data/wicklow.json")));

        HttpServer server = HttpServer.create(new InetSocketAddress(host, port), 0);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.createContext("/", exchange -> {
            try (exchange) {
                handle(exchange, assets, guide);
            }
        });
        server.start();
        System.out.printf("Wicklow Climbing listening on http://%s:%d%n", host, port);
    }

    private static void handle(HttpExchange exchange, Path assets, byte[] guide) throws IOException {
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        if (!exchange.getRequestMethod().equals("GET") && !exchange.getRequestMethod().equals("HEAD")) {
            exchange.getResponseHeaders().set("Allow", "GET, HEAD");
            json(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }

        String path = exchange.getRequestURI().getPath();
        switch (path) {
            case "/api/health" -> json(exchange, 200, "{\"status\":\"ok\"}");
            case "/api/guide" -> send(exchange, 200, JSON, guide);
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
