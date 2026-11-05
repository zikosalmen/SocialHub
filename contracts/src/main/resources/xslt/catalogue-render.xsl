<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
                xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
                xmlns:cat="urn:pagepilot:catalogue:v1"
                exclude-result-prefixes="cat">
    <xsl:output method="xml" encoding="UTF-8" indent="yes"/>

    <xsl:template match="/cat:catalogue">
        <renderedContent>
            <plainText>
                <xsl:apply-templates select="cat:product" mode="plain"/>
            </plainText>
            <htmlPreview>
                <article>
                    <ul>
                        <xsl:apply-templates select="cat:product" mode="html"/>
                    </ul>
                </article>
            </htmlPreview>
        </renderedContent>
    </xsl:template>

    <xsl:template match="cat:product" mode="plain">
        <xsl:text>Product: </xsl:text>
        <xsl:value-of select="cat:name"/>
        <xsl:text> | category: </xsl:text>
        <xsl:value-of select="cat:category"/>
        <xsl:text> | price: </xsl:text>
        <xsl:value-of select="cat:discountedPrice[1]"/>
        <xsl:if test="not(cat:discountedPrice)">
            <xsl:value-of select="cat:price"/>
        </xsl:if>
        <xsl:text> </xsl:text>
        <xsl:value-of select="@currency"/>
        <xsl:text> | stock: </xsl:text>
        <xsl:value-of select="cat:stock"/>
        <xsl:text>&#10;</xsl:text>
    </xsl:template>

    <xsl:template match="cat:product" mode="html">
        <li>
            <strong><xsl:value-of select="cat:name"/></strong>
            <span> — <xsl:value-of select="cat:category"/></span>
            <span> · <xsl:value-of select="cat:price"/> <xsl:value-of select="@currency"/></span>
            <span> · stock <xsl:value-of select="cat:stock"/></span>
        </li>
    </xsl:template>
</xsl:stylesheet>
