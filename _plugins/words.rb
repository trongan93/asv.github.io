require 'liquid'

module Jekyll
  module WordFilters
    # the language of a text from the data files: lang="{{ text | lang_of }}"
    def lang_of(text) = text.to_s =~ /\p{Han}/ ? 'zh-Hant' : 'en'

    # {{ title | keep_words }}   the words of _data/words.yaml and the names of the members stay in one piece at the end of a line.
    # For headings that are seen, not for <title>, attributes or the feed.
    def keep_words(text)
      site = @context.registers[:site]
      words = site.config['keep_words'] ||= begin
        listed = (site.data['words'] || {}).values.flat_map(&:split)
        names = (site.collections['members']&.docs || []).flat_map { |m| m.data['name'].to_s.scan(/\p{Han}{2,4}/) }
        Regexp.union((listed + names).uniq.sort_by { |w| -w.size })
      end
      text.to_s.gsub(words) { |w| %(<span class="nb">#{w}</span>) }
    end
  end
end

Liquid::Template.register_filter(Jekyll::WordFilters)
