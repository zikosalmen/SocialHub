import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parseStringPromise, Builder } from 'xml2js';
import { createError } from '../middleware/errorHandler.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const XSD_DIR = join(__dir, '../contracts/xsd');

/**
 * Parse XML string to JS object (with security restrictions)
 * @param {string} xmlString
 */
export async function parseXml(xmlString) {
  if (!xmlString || typeof xmlString !== 'string') {
    throw createError(400, 'Empty or invalid XML body', 'INVALID_XML');
  }
  if (xmlString.length > 1_000_000) {
    throw createError(413, 'XML document exceeds 1MB limit', 'XML_TOO_LARGE');
  }
  // Anti-XXE: reject DOCTYPE declarations
  if (/<!DOCTYPE/i.test(xmlString)) {
    throw createError(400, 'DOCTYPE declarations are not allowed (XXE prevention)', 'XXE_REJECTED');
  }
  // Check nesting depth (anti Billion Laughs)
  const openTags = (xmlString.match(/<[^/?!][^>]*>/g) || []).length;
  if (openTags > 500) {
    throw createError(400, 'XML document is too deeply nested', 'XML_TOO_DEEP');
  }
  return parseStringPromise(xmlString, {
    explicitArray: false,
    trim: true,
    normalize: true,
  });
}

/** Build a simple XML response string */
export function buildXml(obj) {
  const builder = new Builder({ xmldec: { version: '1.0', encoding: 'UTF-8' } });
  return builder.buildObject(obj);
}

/** Convert products array to PagePilot catalogue XML */
export function buildCatalogueXml(products, sourceSystem = 'import') {
  const doc = {
    catalogue: {
      $: {
        xmlns: 'urn:pagepilot:catalogue:v1',
        sourceSystem,
        syncedAt: new Date().toISOString(),
      },
      product: products.map(p => ({
        $: { id: String(p.id ?? p.sku ?? ''), currency: (p.currency ?? 'TND').toUpperCase().slice(0, 3) },
        name: p.name ?? '',
        category: p.category ?? '',
        ...(p.description ? { description: p.description } : {}),
        price: (parseFloat(p.price) || 0).toFixed(2),
        ...(p.discountedPrice != null ? { discountedPrice: parseFloat(p.discountedPrice).toFixed(2) } : {}),
        stock: parseInt(p.stock ?? p.quantity ?? 0, 10),
        ...(p.url ? { url: p.url } : {}),
        ...(p.imageUrl || p.image || p.photo ? { imageUrl: p.imageUrl || p.image || p.photo } : {}),
      })),
    },
  };
  return buildXml(doc);
}

function decodeXmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/** Parse a single <product> XML block into an item object */
function parseProductBlock(block, score = 0.5) {
  const name = decodeXmlEntities((/<name>([^<]*)<\/name>/i.exec(block) ?? [])[1] ?? '');
  if (!name) return null;
  const price = (/<price>([^<]*)<\/price>/i.exec(block) ?? [])[1] ?? '0';
  const stock = parseInt((/<stock>([^<]*)<\/stock>/i.exec(block) ?? [])[1] ?? '0', 10);
  const id = decodeXmlEntities((/id="([^"]*)"/.exec(block) ?? [])[1] ?? '');
  const currency = (/currency="([^"]*)"/.exec(block) ?? [])[1] ?? 'TND';
  const description = decodeXmlEntities((/<description>([^<]*)<\/description>/i.exec(block) ?? [])[1] ?? '');
  const category = decodeXmlEntities((/<category>([^<]*)<\/category>/i.exec(block) ?? [])[1] ?? '');
  const url = decodeXmlEntities((/<url>([^<]*)<\/url>/i.exec(block) ?? [])[1] ?? '');
  const imageUrl = decodeXmlEntities((/<(?:imageUrl|image|photo)>([^<]*)<\/(?:imageUrl|image|photo)>/i.exec(block) ?? [])[1] ?? '');
  return { id, name, price, currency, stock, description, category, url, imageUrl, score };
}

/** Extract product matches from catalogue XML using simple text search (XPath emulation) */
export function searchCatalogueXml(catalogueXml, keywords, limit = 10) {
  if (!catalogueXml) return [];
  const terms = (keywords || '').toLowerCase().split(/\s+/).filter(w => w.length > 2);

  const matches = [];
  const productRegex = /<product\b[^>]*>([\s\S]*?)<\/product>/g;
  let m;

  // If no terms or terms are very generic, extract products up to limit
  if (terms.length === 0) {
    while ((m = productRegex.exec(catalogueXml)) !== null && matches.length < limit) {
      const item = parseProductBlock(m[0], 0.5);
      if (item) matches.push(item);
    }
    return matches;
  }

  while ((m = productRegex.exec(catalogueXml)) !== null) {
    const block = m[0].toLowerCase();
    const score = terms.filter(t => block.includes(t)).length / terms.length;
    if (score > 0) {
      const item = parseProductBlock(m[0], score);
      if (item) matches.push(item);
    }
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 8);
}

/** Count products in a catalogue XML string */
export function countProducts(xml) {
  if (!xml) return 0;
  return (xml.match(/<product\b/g) || []).length;
}
