package tn.pagepilot.registry;

import java.util.List;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.Ordered;
import org.springframework.ws.config.annotation.WsConfigurer;
import org.springframework.ws.server.EndpointInterceptor;
import org.springframework.ws.soap.server.endpoint.interceptor.PayloadValidatingInterceptor;
import org.springframework.ws.wsdl.wsdl11.SimpleWsdl11Definition;
import tn.pagepilot.soapsupport.SoapRequestSizeLimitFilter;

@Configuration
public class RegistryConfiguration implements WsConfigurer {
    @Bean
    FilterRegistrationBean<SoapRequestSizeLimitFilter> soapRequestSizeLimitFilter() {
        FilterRegistrationBean<SoapRequestSizeLimitFilter> registration =
                new FilterRegistrationBean<>(new SoapRequestSizeLimitFilter());
        registration.addUrlPatterns("/soap/*");
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 10);
        return registration;
    }

    @Bean(name = "registry")
    SimpleWsdl11Definition registryWsdl() {
        return new SimpleWsdl11Definition(new ClassPathResource("wsdl/registry.wsdl"));
    }

    @Override
    public void addInterceptors(List<EndpointInterceptor> interceptors) {
        PayloadValidatingInterceptor validator = new PayloadValidatingInterceptor();
        validator.setSchema(new ClassPathResource("xsd/service-types.xsd"));
        validator.setValidateRequest(true);
        validator.setValidateResponse(true);
        try {
            validator.afterPropertiesSet();
        } catch (Exception exception) {
            throw new IllegalStateException("Could not initialize SOAP contract validation", exception);
        }
        interceptors.add(validator);
    }
}
