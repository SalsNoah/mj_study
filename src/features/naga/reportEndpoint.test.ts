import { expect, it } from 'vitest';
import { parseReportEndpoint, productionReportEndpoint } from './reportEndpoint';
it('requires an explicit HTTPS import service without URL credentials, query or hash', () => {
  for (const value of [undefined, '', '/api/naga-report', 'http://example.test/api/naga-report',
    'https://user:secret@example.test/api/naga-report', 'https://example.test/',
    'https://example.test/api/naga-report?x=1', 'https://example.test/api/naga-report#x']) {
    expect(parseReportEndpoint(value)).toBeNull();
  }
  expect(parseReportEndpoint('https://example.test/api/naga-report'))
    .toBe('https://example.test/api/naga-report');
});

it('only enables the live importer on the existing production URL', () => {
  expect(productionReportEndpoint({origin:'https://salsnoah.github.io',pathname:'/mj_study/'}))
    .toBe('https://mj-study-naga-import.sals-noah-contact.chatgpt.site/api/naga-report');
  expect(productionReportEndpoint({origin:'https://example.test',pathname:'/mj_study/'})).toBeNull();
  expect(productionReportEndpoint({origin:'https://salsnoah.github.io',pathname:'/another/'})).toBeNull();
});
