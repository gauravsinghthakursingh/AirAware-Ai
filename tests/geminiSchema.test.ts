import { describe, expect, it } from 'vitest';
import {
  parseAndValidateAssistantJson,
  parseAndValidateRoutineJson,
} from '../server/services/geminiService.ts';

describe('Gemini Structured JSON Schema Validation', () => {
  it('accepts valid structured assistant JSON response', () => {
    const validJson = JSON.stringify({
      summary: 'Morning outdoor walking is not advisable today due to elevated PM2.5.',
      riskContext: 'Measured US AQI is 172 with calm winds increasing winter smog trapping.',
      recommendations: [
        {
          title: 'Shift walk to indoor space',
          action: 'Complete a 25-minute brisk walk indoors in a HEPA-filtered room.',
          whyItMatters: 'Elevated PM2.5 penetrates deep into lung tissue during brisk breathing.',
          expectedImpact: 'Substantially lowers inhaled fine particle exposure during peak smog.',
          priority: 'high',
          category: 'health_protection',
        },
      ],
      indoorGuidance: ['Run true HEPA filtration on medium-high and keep windows sealed.'],
      assumptions: ['Assumes user has access to an indoor room with closed windows.'],
      uncertainties: ['Gridded reanalysis may differ from hyperlocal street-level traffic spikes.'],
      disclaimer: 'Informational environmental guidance only — not medical advice.',
      dataAttribution: 'Grounded in Open-Meteo Air Quality & Weather API readings.',
    });

    const parsed = parseAndValidateAssistantJson(validJson);
    expect(parsed.recommendations).toHaveLength(1);
    expect(parsed.recommendations[0].priority).toBe('high');
  });

  it('rejects malformed or non-JSON Gemini output cleanly', () => {
    expect(() => parseAndValidateAssistantJson('{broken json')).toThrow(
      /malformed JSON/i
    );
    expect(() => parseAndValidateAssistantJson('')).toThrow(/empty response/i);
  });

  it('rejects schema-incomplete Gemini responses missing uncertainties or disclaimer', () => {
    const incomplete = JSON.stringify({
      summary: 'Air quality looks moderate today.',
      riskContext: 'US AQI is 80.',
      recommendations: [],
    });
    expect(() => parseAndValidateAssistantJson(incomplete)).toThrow(
      /schema validation/i
    );
  });

  it('validates daily routine structured JSON and rejects invalid period enums', () => {
    const invalidRoutine = JSON.stringify({
      overview: 'Daily routine overview for moderate winter smog.',
      blocks: [
        {
          period: 'midnight_party',
          title: 'Invalid block',
          timeWindow: '00:00',
          priority: 'low',
          steps: ['Stay inside'],
          expectedBenefit: 'Lower exposure',
          whyItMatters: 'PM2.5 peaks overnight',
        },
      ],
      assumptions: ['Standard home layout'],
      uncertainties: ['Wind shift uncertainty'],
      disclaimer: 'Not medical advice or diagnosis.',
    });

    expect(() => parseAndValidateRoutineJson(invalidRoutine)).toThrow(
      /schema validation/i
    );
  });
});
