# Camera

Watches the foosball table through an IP camera, detects goals and shows a live
page with score, shot speed, heatmap and goal clips. It runs next to the camera in
Docker, separately from the Worker, and can report goals to the match app.

## How it works

- **go2rtc** holds the one camera connection and re-serves it: RTSP to the app,
  MJPEG to the page.
- **app** (`python3 -m foosball`, standard library only) runs two ffmpeg processes:
  - analysis: warps the playing field to 120x200 at 25 fps (`capture.warp_filter`)
    and pipes the frames to `vision.BallDetector`;
  - clips: 2 s stream-copy segments; on a goal about 6 s around it are joined into
    `/data/clips/goal-<event>.mp4`.
- **Ball**: white pixels (all of R, G, B >= `white_level`) minus a learnt static mask
  (pitch lines), blobs of ball size, nearest to the last position.
- **Goal** (`game.Tracker`, thresholds in `game.Settings`): the ball was last seen in
  a goal mouth, or heading into one fast, and is gone for 1.2 s. If the camera cannot
  see one goal (`HIDDEN_END` in `.env`), a ball lost near it and served again mid-field
  1.5–20 s later is a goal there too. When the picture drops out, the ball's past is
  forgotten: a goal scored then is missed, not guessed. The `+1/−1` buttons correct the
  score on this page only, not in the match app.
- **Data**: SQLite `/data/foosball.db`, `/data/calibration.json` and the clips, in the
  Docker volume `foosball-live_data`. Nothing leaves the machine except the goal
  reports described below.
  The Compose project is named `foosball-live` because the stored data hangs on that
  name: renaming it would start with a new, empty volume.

A camera that is switched off is normal: the page says „nehraje se“ and detection
starts again by itself within a minute. The live picture on a page left open can take a
few seconds longer. `/healthz` always answers 200; its `ok` is false
only when a part of the app stopped (`/readyz` then answers 503).

## Run

```
cp deploy/env.example .env    # fill in the camera, chmod 600
docker compose -f deploy/docker-compose.yml --env-file .env up -d
```

The page is on `http://127.0.0.1:8080` and **has no login**, so do not put it on the
public internet. It answers only to an IP address or a name without a dot. To listen on a private address as well, or to pin the Docker subnet,
pass a second file of your own: `-f deploy/docker-compose.yml -f site.yml`.

Then open `/calibrate` and click the four field corners clockwise from the top left.
`Prohodit strany` swaps which team defends the top goal.

## Reporting goals to the match app

Off by default. Set `FOTBALEK_URL`, `TABLE_TOKEN` and `FOTBALEK_RED_SIDE` in `.env`
and every detected goal is sent to `POST /api/table/goal`, which adds it to the match
running there. Without a running match the goal is not counted. A goal is sent once and
never retried, so a network failure can lose a goal but never count it twice. Correct a
wrong or missing one in the match app itself.

## Test recordings

Live scoring keeps nothing but goal clips. To tune detection, record an announced test
game of at most 30 minutes with `RAW_DIR=/path/to/recordings deploy/record-test.sh 30`.
`docker stop foosball-rec` ends it early. People are visible in recordings and clips:
keep both out of the repository.

## Tests

`python3 -m unittest discover -s tests -t .` in this folder. The CameraOff test needs a
few seconds, the rest is immediate.
