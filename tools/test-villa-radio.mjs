import { test } from "node:test";
import assert from "node:assert/strict";
import { createVillaRadio, findVillaRecording } from "../src/audio/villaRadio.js";

class MockMedia extends EventTarget {
  plays = 0;
  readyState = 2;
  constructor() {
    super();
    this.src = "first";
  }
  set src(url) {
    this.url = url;
    this.paused = true;
    this.currentTime = 0;
  }
  get src() { return this.url; }
  async play() { this.plays++; this.paused = false; }
  pause() { this.paused = true; }
  fire(type) { this.paused = true; this.dispatchEvent(new Event(type)); }
}

test("Detecta el nombre de la grabación sin alterar su ruta", () => {
  for (const name of ["Los peces en el río.mp3", "Los_peces_en_el_rio.ogg",
    "los-peces-en-el-rio.M4A", "LOS PECES EN EL RÍO.wav"]) {
    assert.equal(findVillaRecording(["otro.mp3", name]), name);
  }
  assert.equal(findVillaRecording(["peces.mp3", "Los peces en el río.mp3.bak"]), null);
});

test("Sin segunda grabación se conserva el bucle y la posición", () => {
  const media = new MockMedia();
  const radio = createVillaRadio(media, null);
  assert.equal(media.loop, true);
  radio.tick(0);
  media.currentTime = 12;
  radio.pause();
  assert.equal(media.paused, true);
  assert.equal(radio.tick(0.2), 12);
  assert.equal(media.src, "first");
});

test("Alterna al terminar, respeta la pausa y solo sincroniza el desfile con la primera", () => {
  const media = new MockMedia();
  const radio = createVillaRadio(media, "second");
  assert.equal(media.loop, false);
  radio.tick(0);
  radio.tick(1);
  assert.equal(media.plays, 1);
  media.fire("ended");
  assert.equal(media.src, "second");
  assert.equal(media.paused, true);
  assert.equal(radio.tick(2), null);
  media.currentTime = 15;
  radio.pause();
  assert.equal(radio.tick(3), null);
  assert.equal(media.currentTime, 15);
  media.fire("ended");
  assert.equal(media.src, "first");
  assert.equal(radio.tick(4), 0);
});

test("Si falla una pista sigue la disponible, si fallan ambas se detienen los intentos", () => {
  for (const failFirst of [true, false]) {
    const media = new MockMedia();
    const radio = createVillaRadio(media, "second");
    if (!failFirst) media.fire("ended");
    media.fire("error");
    assert.equal(media.src, failFirst ? "second" : "first");
    assert.equal(media.loop, true);
    radio.tick(1);
    assert.equal(media.paused, false);
    media.fire("error");
    assert.equal(radio.tick(5), null);
    assert.equal(media.plays, 1);
  }
});
