package tn.pagepilot.xmlcore.model;

import jakarta.xml.bind.annotation.XmlAccessType;
import jakarta.xml.bind.annotation.XmlAccessorType;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlSchema;
import jakarta.xml.bind.annotation.XmlType;
import java.util.ArrayList;
import java.util.List;

@XmlRootElement(name = "catalogue", namespace = ProductCatalogue.NAMESPACE)
@XmlAccessorType(XmlAccessType.FIELD)
@XmlType(name = "", propOrder = {"products"})
public class ProductCatalogue {
    public static final String NAMESPACE = "urn:pagepilot:catalogue:v1";

    @XmlElement(name = "product", namespace = NAMESPACE)
    private List<Product> products = new ArrayList<>();

    @XmlAttribute(name = "sourceSystem")
    private String sourceSystem;

    @XmlAttribute(name = "syncedAt")
    private String syncedAt;

    public List<Product> getProducts() {
        return products;
    }

    public void setProducts(List<Product> products) {
        this.products = products == null ? new ArrayList<>() : new ArrayList<>(products);
    }

    public String getSourceSystem() {
        return sourceSystem;
    }

    public void setSourceSystem(String sourceSystem) {
        this.sourceSystem = sourceSystem;
    }

    public String getSyncedAt() {
        return syncedAt;
    }

    public void setSyncedAt(String syncedAt) {
        this.syncedAt = syncedAt;
    }
}
