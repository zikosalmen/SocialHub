package tn.pagepilot.xmlcore.model;

import jakarta.xml.bind.annotation.XmlAccessType;
import jakarta.xml.bind.annotation.XmlAccessorType;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlType;
import java.math.BigDecimal;

@XmlAccessorType(XmlAccessType.FIELD)
@XmlType(name = "", propOrder = {"name", "category", "description", "price", "discountedPrice", "stock", "url"})
public class Product {
    @XmlElement(namespace = ProductCatalogue.NAMESPACE, required = true)
    private String name;
    @XmlElement(namespace = ProductCatalogue.NAMESPACE, required = true)
    private String category;
    @XmlElement(namespace = ProductCatalogue.NAMESPACE)
    private String description;
    @XmlElement(namespace = ProductCatalogue.NAMESPACE, required = true)
    private BigDecimal price;
    @XmlElement(namespace = ProductCatalogue.NAMESPACE)
    private BigDecimal discountedPrice;
    @XmlElement(namespace = ProductCatalogue.NAMESPACE, required = true)
    private int stock;
    @XmlElement(namespace = ProductCatalogue.NAMESPACE)
    private String url;
    @XmlAttribute(name = "id", required = true)
    private String id;
    @XmlAttribute(name = "currency", required = true)
    private String currency;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }
    public BigDecimal getDiscountedPrice() { return discountedPrice; }
    public void setDiscountedPrice(BigDecimal discountedPrice) { this.discountedPrice = discountedPrice; }
    public int getStock() { return stock; }
    public void setStock(int stock) { this.stock = stock; }
    public String getUrl() { return url; }
    public void setUrl(String url) { this.url = url; }
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
}
