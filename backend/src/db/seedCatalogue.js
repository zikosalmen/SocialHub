import { db } from './database.js';
import { buildCatalogueXml } from '../xml/xmlUtils.js';

export function seedDemoCatalogue() {
  const tenantId = 'ten-00000000-0000-0000-0000-000000000001';

  const existing = db.prepare('SELECT product_count FROM tenant_catalogues WHERE tenant_id = ?').get(tenantId);
  if (existing && existing.product_count > 0) {
    return;
  }

  const sampleProducts = [
    {
      id: 'prod-001',
      name: 'Pain complet au levain traditionnel',
      category: 'Boulangerie artisanale',
      description: 'Pain au levain naturel cuit au feu de bois, riche en fibres et conservation 5 jours',
      price: 4.50,
      stock: 25,
      currency: 'TND',
    },
    {
      id: 'prod-002',
      name: 'Croissant pur beurre artisanal',
      category: 'Viennoiserie',
      description: 'Feuilletage croustillant au beurre fin de ferme, dorure dorée au four chaque matin',
      price: 2.20,
      stock: 40,
      currency: 'TND',
    },
    {
      id: 'prod-003',
      name: "Huile d'olive extra-vierge bio 1L",
      category: 'Épicerie fine',
      description: 'Première pression à froid, terroir tunisien de Zaghouan, acidité inférieure à 0.2%',
      price: 28.00,
      stock: 18,
      currency: 'TND',
    },
    {
      id: 'prod-004',
      name: 'Café moulu Grand Cru sélection 250g',
      category: 'Cafés & Thés',
      description: "Assemblage 100% Arabica torréfaction artisanale à l'ancienne, notes de noisette et chocolat",
      price: 12.50,
      stock: 35,
      currency: 'TND',
    },
    {
      id: 'prod-005',
      name: "Savon naturel à l'huile d'olive et lavande",
      category: 'Cosmétique naturelle',
      description: 'Saponifié à froid, sans parfum de synthèse ni paraben, doux pour peaux sensibles',
      price: 6.00,
      stock: 50,
      currency: 'TND',
    },
    {
      id: 'prod-006',
      name: 'Miel de thym pur de montagne 500g',
      category: 'Produits du terroir',
      description: 'Miel récolté artisanalement sur les collines de Kroumirie, vertus antiseptiques et goût boisé',
      price: 34.00,
      stock: 15,
      currency: 'TND',
    },
  ];

  const xml = buildCatalogueXml(sampleProducts, 'PagePilot Boutique Démo');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO tenant_catalogues (tenant_id, xml_content, product_count, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(tenant_id) DO UPDATE SET
      xml_content = excluded.xml_content,
      product_count = excluded.product_count,
      updated_at = excluded.updated_at
  `).run(tenantId, xml, sampleProducts.length, now);

  console.log('[Seed] Demo catalogue seeded with', sampleProducts.length, 'products');
}

seedDemoCatalogue();
