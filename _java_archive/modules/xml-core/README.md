# XML Core / TP1

The module demonstrates the course exercises using the PagePilot product
catalogue:

- XSD validation for a valid and an invalid XML catalogue
- XPath filtering by category, maximum price and stock
- XSLT rendering into plain-text and HTML-preview modes
- JAXB XML-to-object and object-to-XML mapping
- Defensive parsing with an input size cap, disabled DTD/entity resolution and
  an element-depth limit

Run the unit and security regression tests from the project root:

~~~powershell
mvn --batch-mode -pl modules/xml-core -am verify
~~~

Run the executable demonstration from the project root:

~~~powershell
mvn --batch-mode -pl contracts,modules/xml-core -am install
mvn --batch-mode -f modules/xml-core/pom.xml exec:java
~~~

The demonstration validates the catalogue against XSD, filters it with XPath,
renders text and an HTML-preview structure with the bundled XSLT, and maps the
XML to JAXB objects. XML parsers reject DTDs and external entities and enforce
a 1 MB input limit and a 64-element nesting cap.
