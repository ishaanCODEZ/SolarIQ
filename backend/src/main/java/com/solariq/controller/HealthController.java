package com.solariq.controller;

import org.springframework.web.bind.annotation.CrossOrigin;

import java.util.Map;

import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestTemplate;

@RestController
@CrossOrigin(origins = "http://localhost:5173")
@RequestMapping("/api")
public class HealthController {

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of(
                "status", "UP",
                "service", "SolarIQ Backend");
    }

    @GetMapping("/analytics/overview")
    @SuppressWarnings("null")
    public Map<String, Object> analyticsOverview() {
        try {
            return restTemplate.exchange(
                    "http://127.0.0.1:8000/api/overview",
                    HttpMethod.GET,
                    null,
                    new ParameterizedTypeReference<Map<String, Object>>() {
                    }).getBody();
        } catch (Exception e) {
            return Map.of(
                    "status", "ERROR",
                    "message", "Analytics engine unavailable: " + e.getMessage());
        }
    }
}
