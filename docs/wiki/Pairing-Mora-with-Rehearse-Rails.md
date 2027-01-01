# Pairing Mora with Rehearse-Rails

The Mora Suite is intentionally duck-typed and never hard-depends on `rehearse-rails`. You can drop any combination of `mora-kana`, `mora-speech`, and `mora-sim` into a Rails spaced-repetition app using the starter recipe in [`templates/rails-rehearse-mora/`](https://github.com/QuintinAdam/mora/tree/main/templates/rails-rehearse-mora).

## Architecture

1. **Answer Grading (`mora-kana`):** Compare expected and learner-typed kana readings with `Mora::Kana.diff`, inspect `counts_by_kind` and `mora_error_rate`, render accessible `to_html` feedback, and map the error profile to an FSRS-6 rating (`:again`, `:hard`, `:good`, `:easy`).
2. **Distractor Seeding (`mora-kana`):** Use `Mora::Kana.distractors(card.reading, count: 3, seed: card.id)` for deterministic multiple-choice quizzes without hand-curating wrong answers.
3. **Card Enrichment (`mora-speech`):** Run `EnrichJapaneseCardJob` asynchronously via ActiveJob to call `Mora::Speech::Client#tokenize`, `#pitch_contour`, and `#tts`, saving aligned furigana spans, inline pitch-accent SVG, and cached WAV audio.
4. **Workload Forecasting (`mora-sim`):** Export your scheduler's 21-parameter FSRS-6 weight array directly into `mora-sim` to forecast review load, backlog carryover, and burnout spikes before shipping a new deck or unlock curve.

## Starter Files

| File | Role |
| --- | --- |
| `Gemfile.snippet` | Adds `mora-kana`, `mora-speech`, and optional `rehearse-rails` |
| `config/initializers/mora.rb` | Configures `Mora::Speech::Client` from `MORA_SPEECH_URL` / timeout env vars |
| `app/services/mora_answer_grader.rb` | Wraps `Mora::Kana.diff` into structured JSON, accessible HTML, and suggested rating |
| `app/services/mora_distractor_seeder.rb` | Wraps `Mora::Kana.distractors` |
| `app/jobs/enrich_japanese_card_job.rb` | Async card enrichment with graceful fallback if sidecar is offline |
| `app/views/reviews/_kana_diff.html.erb` | Accessible ERB partial for diff spans and pitch SVG |
| `app/assets/stylesheets/mora_diff.css` | Washi Light / Sumi Dark design tokens & non-color-only underlines |
| `docker-compose.mora.yml` | Sidecar Compose configuration with BYO accent mount and VOICEVOX profile |

## Example Rating Mapping

```ruby
grade = MoraAnswerGrader.call(
  expected: card.reading,
  actual: params[:answer],
  particles: Array(card.particles),
  elapsed_ms: params[:elapsed_ms]&.to_i
)

# Pass grade[:suggested_rating] (:again, :hard, :good, :easy) to rehearse-rails
# Rehearse::Scheduler.review(card, rating: grade[:suggested_rating])
```

## Example `mora-sim` Weight Export Check

```bash
npx @mora-jp/sim run core-2k-jp \
  --days 180 \
  --target-retention 0.90 \
  --compare sm2,leitner \
  --weights '[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542]'
```

## Using the Agent Skill Pack

If you develop with an AI coding agent, load [`skills/mora/SKILL.md`](https://github.com/QuintinAdam/mora/blob/main/skills/mora/SKILL.md) for concise Mora Suite conventions, clean-room constraints, and cross-package integration recipes.
