# The name of the professor is not translated. A browser that translates the page (Google Translate in Chrome) otherwise makes up
# Chinese characters for "Trong-An Bui"; the right ones are 裴重恩. Only running text gets the mark, no attribute, script or title.
module NamesStay
  NAME = /Trong[- ]An Bui(?: ?[(（]?裴重恩[)）]?)?|Bui,? Trong[- ]An|裴重恩/
  HAN = /[(（]?裴重恩[)）]?/          # stays in one piece at the end of a line
  PIECES = %r{<(script|style|title|textarea|svg)\b.*?</\1>|<!--.*?-->|<[^>]*>|[^<]+}mi

  def self.mark(html)
    html.gsub(PIECES) { |piece| piece.start_with?('<') ? piece : piece.gsub(NAME) { |name| %(<span translate="no">#{name.sub(HAN) { |han| %(<span class="nb">#{han}</span>) }}</span>) } }
  end
end

Jekyll::Hooks.register [:pages, :documents], :post_render do |page|
  page.output = NamesStay.mark(page.output) if page.output_ext == '.html' && page.output
end
