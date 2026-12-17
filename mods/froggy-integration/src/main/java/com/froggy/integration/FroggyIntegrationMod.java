package com.froggy.integration;

import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientPlayerEntity;
import net.minecraft.util.math.BlockPos;
import net.minecraft.registry.RegistryKey;
import net.minecraft.world.biome.Biome;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonArray;

public class FroggyIntegrationMod implements ModInitializer {
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(500)).build();
    private static final Gson GSON = new Gson();
    private static int tick = 0;
    private static long sessionStart = System.currentTimeMillis();
    private static Double prevGamma = null;

    @Override
    public void onInitialize() {
        // For a full client mod, move to ClientModInitializer; scaffold shows bridge protocol.
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            tick++;
            if (tick % 20 != 0) return; // once per second
            sendHeartbeat(client);
        });
    }

    private void sendHeartbeat(MinecraftClient client) {
        try {
            JsonObject body = new JsonObject();
            body.addProperty("mcVersion", MinecraftClient.getInstance().getGameVersion());
            body.addProperty("fps", client.getCurrentFps());
            body.addProperty("sessionSeconds", (System.currentTimeMillis() - sessionStart) / 1000);
            ClientPlayerEntity p = client.player;
            if (p != null) {
                body.addProperty("x", p.getX());
                body.addProperty("y", p.getY());
                body.addProperty("z", p.getZ());
                body.addProperty("health", p.getHealth());
                body.addProperty("food", p.getHungerManager().getFoodLevel());
                body.addProperty("dimension", p.getWorld().getRegistryKey().getValue().toString());
                BlockPos pos = p.getBlockPos();
                var biome = p.getWorld().getBiome(pos);
                body.addProperty("biome", biome.getKey().map(k -> k.getValue().toString()).orElse("unknown"));
            }
            if (client.getCurrentServerEntry() != null) body.addProperty("serverName", client.getCurrentServerEntry().address);
            else if (client.isInSingleplayer()) body.addProperty("worldName", "Singleplayer");
            body.addProperty("fullbright", prevGamma != null);

            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:32145/heartbeat"))
                .timeout(Duration.ofMillis(500))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(GSON.toJson(body)))
                .build();
            HTTP.sendAsync(req, HttpResponse.BodyHandlers.ofString()).thenAccept(resp -> {
                try {
                    JsonObject json = GSON.fromJson(resp.body(), JsonObject.class);
                    if (json.has("commands")) {
                        JsonArray cmds = json.getAsJsonArray("commands");
                        cmds.forEach(c -> handleCommand(client, c.getAsJsonObject()));
                    }
                } catch (Exception ignored) {}
            });
        } catch (Exception ignored) {}
    }

    private void handleCommand(MinecraftClient client, JsonObject cmd) {
        String type = cmd.has("type") ? cmd.get("type").getAsString() : "";
        if ("toggle_fullbright".equals(type)) {
            var options = client.options;
            if (prevGamma == null) {
                prevGamma = options.getGamma().getValue();
                options.getGamma().setValue(16.0);
            } else {
                options.getGamma().setValue(prevGamma);
                prevGamma = null;
            }
        }
    }
}
