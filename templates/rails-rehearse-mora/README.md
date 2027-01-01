# Rails + `rehearse-rails` + Mora Starter Recipe

Drop-in integration files for wiring **`mora-kana`** (learner kana diffing & distractor generation) and **`mora-speech`** (furigana tokenization, pitch-accent SVG contours, and cached TTS audio) into a Ruby on Rails application using **`rehearse-rails`** or any FSRS-6 scheduler.

> **Clean-room notice:** This recipe bundles **zero** licensed dictionaries, corpora, or audio weights. Bring your own UTF-8 accent TSV/CSV file via `MORA_ACCENT_DICT_PATH` (see [`docker-compose.mora.yml`](./docker-compose.mora.yml)).

---

## Included Files

| File | Destination in your Rails app | Purpose |
| --- | --- | --- |
| `Gemfile.snippet` | Merge into `Gemfile` | Adds `mora-kana`, `mora-speech`, and optional `rehearse-rails` |
| `config/initializers/mora.rb` | `config/initializers/mora.rb` | Configures `Mora::Speech::Client` from env vars |
| `app/services/mora_answer_grader.rb` | `app/services/mora_answer_grader.rb` | Wraps `Mora::Kana.diff` into structured JSON, accessible HTML, and suggested FSRS-6 rating |
| `app/services/mora_distractor_seeder.rb` | `app/services/mora_distractor_seeder.rb` | Wraps `Mora::Kana.distractors` for deterministic multiple-choice distractors |
| `app/jobs/enrich_japanese_card_job.rb` | `app/jobs/enrich_japanese_card_job.rb` | ActiveJob enriching cards with furigana JSON, pitch SVG, and cached TTS audio |
| `app/views/reviews/_kana_diff.html.erb` | `app/views/reviews/_kana_diff.html.erb` | Accessible ERB partial for learner diff feedback & pitch-accent SVG |
| `app/assets/stylesheets/mora_diff.css` | `app/assets/stylesheets/mora_diff.css` | Washi Light / Sumi Dark design tokens & non-color-only diff styles |
| `docker-compose.mora.yml` | Project root (alongside `compose.yml`) | Sidecar `mora-speech` server with BYO accent dict mount & optional VOICEVOX profile |

---

## Quick Start

### 1. Copy the starter files

```bash
cp -r templates/rails-rehearse-mora/config/initializers/mora.rb your-app/config/initializers/
cp -r templates/rails-rehearse-mora/app/services/* your-app/app/services/
cp -r templates/rails-rehearse-mora/app/jobs/* your-app/app/jobs/
cp -r templates/rails-rehearse-mora/app/views/reviews your-app/app/views/
cp -r templates/rails-rehearse-mora/app/assets/stylesheets/mora_diff.css your-app/app/assets/stylesheets/
cp templates/rails-rehearse-mora/docker-compose.mora.yml your-app/
```

Merge `Gemfile.snippet` into your app's `Gemfile`, then run:

```bash
bundle install
```

### 2. Start the `mora-speech` sidecar

```bash
# Default mode (deterministic mock TTS + Sudachi/mock NLP, zero external models)
docker compose -f docker-compose.mora.yml up -d

# With your own accent dictionary TSV/CSV (2-col: reading\tnucleus or 3-col: surface\treading\tnucleus)
MORA_ACCENT_DICT_DIR=/path/to/dict-dir MORA_ACCENT_DICT_FILE=your_accents.tsv docker compose -f docker-compose.mora.yml up -d

# With optional local VOICEVOX engine
docker compose -f docker-compose.mora.yml --profile voicevox up -d
```

Set environment variables in your Rails environment (e.g., `.env` or deployment config):

```bash
MORA_SPEECH_URL=http://localhost:8000
MORA_SPEECH_TIMEOUT=10
MORA_SPEECH_TTS_BACKEND=mock # or "voicevox" / "aivisspeech"
```

### 3. Grade a learner answer in a controller

```ruby
class ReviewsController < ApplicationController
  def create
    card = Card.find(params[:card_id])
    @grade = MoraAnswerGrader.call(
      expected: card.reading,
      actual: params[:answer],
      particles: Array(card.particles),
      elapsed_ms: params[:elapsed_ms]&.to_i
    )
    @pitch_svg = card.pitch_svg

    # Pass the suggested FSRS-6 rating (:again, :hard, :good, :easy) to rehearse-rails
    # (or your own FSRS-6 scheduler).
    # Rehearse::Scheduler.review(card, rating: @grade[:suggested_rating])

    respond_to do |format|
      format.turbo_stream
      format.json { render json: @grade }
    end
  end
end
```

Render the partial in your view:

```erb
<%= render "reviews/kana_diff",
           grade: @grade,
           pitch_svg: @pitch_svg,
           word: @card.surface,
           reading: @card.reading %>
```

> Make sure `mora_diff.css` is imported by your asset pipeline (Propshaft, Sprockets, or CSS bundling).

### 4. Seed multiple-choice distractors

```ruby
distractors = MoraDistractorSeeder.call(
  reading: card.reading,
  count: 3,
  seed: card.id
)
# => e.g. ["はし", "ぱし", "ばあし"] (deterministic when seed is provided)
```

### 5. Enrich cards asynchronously

Expected attributes on your card model (adjust `EnrichJapaneseCardJob` column names to match your schema):

- `surface` (`string`) — e.g. `"箸"` or `"橋を食べる"`
- `reading` (`string`, optional) — kana reading used to disambiguate homographs
- `furigana_json` (`jsonb` / `text`) — aligned spans `[{surface, reading, is_kanji}]`
- `pitch_svg` (`text`) — accessible inline SVG diagram (`role="img"`, `<title>`, `<desc>`)
- `pitch_class` (`string`, optional) — `"heiban"`, `"atamadaka"`, `"nakadaka"`, or `"odaka"`
- `pitch_nucleus` (`integer`, optional) — accent downstep nucleus
- `audio` (`has_one_attached :audio`) — optional ActiveStorage attachment for synthesized WAV

Enqueue on card creation or batch import:

```ruby
EnrichJapaneseCardJob.perform_later(card.id)
```

If the `mora-speech` sidecar is temporarily offline, `EnrichJapaneseCardJob` logs a structured warning and returns cleanly (or can be configured to retry via `retry_on`).

### 6. Pair with `mora-sim` for workload planning

Export your 21-parameter FSRS-6 weight array from `rehearse-rails` (or your scheduler) directly into `@mora-jp/sim`:

```bash
npx @mora-jp/sim run core-2k-jp \
  --days 180 \
  --target-retention 0.90 \
  --compare sm2,leitner \
  --weights '[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542]'
```

---

## License

MIT — see the repository `LICENSE` file.
