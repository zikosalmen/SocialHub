package tn.pagepilot.soapsupport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class SoapRequestSizeLimitFilterTest {
    private final SoapRequestSizeLimitFilter filter = new SoapRequestSizeLimitFilter();

    @Test
    void rejectsAnOversizedChunkedRequestBeforeForwardingIt() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/soap/knowledge") {
            @Override
            public long getContentLengthLong() {
                return -1L;
            }
        };
        request.setContent(Arrays.copyOf(new byte[SoapRequestSizeLimitFilter.MAX_REQUEST_BYTES],
                SoapRequestSizeLimitFilter.MAX_REQUEST_BYTES + 1));
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals(jakarta.servlet.http.HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE, response.getStatus());
        assertNull(chain.getRequest());
    }

    @Test
    void acceptsARequestAtTheConfiguredLimit() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/soap/knowledge");
        request.setContent(new byte[SoapRequestSizeLimitFilter.MAX_REQUEST_BYTES]);
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals(SoapRequestSizeLimitFilter.MAX_REQUEST_BYTES,
                ((jakarta.servlet.http.HttpServletRequest) chain.getRequest()).getContentLength());
    }
}
