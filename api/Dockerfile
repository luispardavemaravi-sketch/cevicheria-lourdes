# ---- Etapa 1: build ----
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
# Maven Central puede devolver 429 en runners compartidos de CI: menos hilos y respaldo al mirror oficial (-U ignora .lastUpdated).
RUN mvn -B -q -ntp -Dmaven.artifact.threads=2 dependency:go-offline \
    || { echo "Reintentando descarga Maven desde mirror oficial..." >&2; \
         printf '<settings><mirrors><mirror><id>gcs-central</id><mirrorOf>central</mirrorOf><url>https://maven-central.storage-download.googleapis.com/maven2</url></mirror></mirrors></settings>' > /tmp/settings-mirror.xml; \
         mvn -B -q -ntp -U -s /tmp/settings-mirror.xml -Dmaven.artifact.threads=2 dependency:go-offline; \
         rm -f /tmp/settings-mirror.xml; }
COPY src ./src
RUN mvn -B -q -ntp package -DskipTests \
    || { printf '<settings><mirrors><mirror><id>gcs-central</id><mirrorOf>central</mirrorOf><url>https://maven-central.storage-download.googleapis.com/maven2</url></mirror></mirrors></settings>' > /tmp/settings-mirror.xml; \
         mvn -B -q -ntp -U -s /tmp/settings-mirror.xml package -DskipTests; \
         rm -f /tmp/settings-mirror.xml; }

# ---- Etapa 2: runtime (solo JRE, usuario sin privilegios) ----
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN groupadd --system app && useradd --system --gid app --no-create-home app
COPY --from=build /app/target/api-*.jar app.jar
USER app
EXPOSE 8080
ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_OPTS="-XX:MaxRAMPercentage=70 -Duser.timezone=UTC"
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
