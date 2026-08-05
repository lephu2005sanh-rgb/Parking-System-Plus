package com.swp391.parking.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Serve anh da upload (uploads/vehicles/**, uploads/avatars/**) qua URL tinh
 * — can thiet vi trinh duyet goi <img src="..."> khong dinh kem Authorization
 * header, nen cac duong dan nay phai la static resource cong khai (xem
 * SecurityConfig.PUBLIC_URLS), khong phai API JSON qua controller.
 */
@Slf4j
@Configuration
public class StaticResourceConfig implements WebMvcConfigurer {

    @Value("${vehicle.upload-dir:uploads/vehicles}")
    private String vehicleUploadDir;

    @Value("${avatar.upload-dir:uploads/avatars}")
    private String avatarUploadDir;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/uploads/vehicles/**")
                .addResourceLocations(toLocation(vehicleUploadDir));
        registry.addResourceHandler("/uploads/avatars/**")
                .addResourceLocations(toLocation(avatarUploadDir));
    }

    // Spring resolve resource location luc startup — neu thu muc chua ton tai
    // o thoi diem do (vd chua ai upload lan nao), mot so ResourceResolver se
    // coi location la "khong hop le" va bo qua vinh vien du sau nay thu muc
    // co duoc tao (boi lan upload dau tien). Tao san thu muc truoc khi dang
    // ky handler de tranh 404/500 gia sau khi restart tren may/moi trien khai.
    private String toLocation(String dir) {
        Path path = Path.of(dir).toAbsolutePath().normalize();
        try {
            Files.createDirectories(path);
        } catch (IOException e) {
            log.warn("Could not pre-create upload dir {}", path, e);
        }
        return path.toUri().toString();
    }
}
