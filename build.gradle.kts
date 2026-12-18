plugins {
    kotlin("jvm") version "2.4.21"
    application
}

group = "com.praktikum.testing"
version = "1.0-SNAPSHOT"

repositories {
    mavenCentral()
}

dependencies {
    testImplementation(kotlin("test"))
}

kotlin {
    jvmToolchain(21)
}

application {
    mainClass.set("com.praktikum.testing.MainKt")
}

tasks.test {
    useJUnitPlatform()
}
