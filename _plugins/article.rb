require 'liquid'
require 'nokogiri'

# Reading layout of posts, write-ups, courses and member pages. The Markdown stays plain; these
# filters add the structure that _sass/_article.scss and _sass/_media.scss are written for:
#
#   {{ content | article: page.title }}   the text, with
#     .twin        a Chinese paragraph beside the English one that follows it
#     .duo         a heading "中文｜English" as two parts
#     .shot        one or more pictures in rows (.shot-row), with the centred line below them as caption
#     .logos       four or more pictures in one paragraph
#     .table-scroll, .video, .hash (a line of #tags)
#   and pictures get width, height and lazy loading. Words are never changed.
#
#   {{ body | pictures }}       small copies of its pictures, for the button "All pictures"
#   {{ body | headings }}       [{ id, rank, html }] for the list of contents
#   {{ path | image_size }}     [width, height] of a file of the site
#   {{ text | plain_words }}    the words alone, for the search index and the descriptions in <head>
module Jekyll
  module ArticleFilters
    HAN = /\p{Han}/
    TEXT_TAGS = %w[p ul ol].freeze

    # title, image: those of the page; the text does not say or show them again right away
    def article(html, title = nil, image = nil)
      doc = Nokogiri::HTML5.fragment(html.to_s)
      doc.xpath('.//comment()').each(&:remove)
      ArticleMaker.new(doc, title.to_s, image.to_s, @context.registers[:site].data['pictures'] || {}).run
      doc.to_html
    end

    def headings(html)
      html.to_s.scan(/<h[2-6]([^>]*)>(.*?)<\/h[2-6]>/m).filter_map do |attributes, inner|
        id = attributes[/ id="([^"]*)"/, 1]
        next if id.nil? || attributes.include?('is-title')
        { 'id' => id, 'rank' => attributes[/rank-(\d)/, 1].to_i, 'html' => inner }
      end
    end

    # addresses of the small copies of an article's pictures, in order
    def pictures(html)
      Nokogiri::HTML5.fragment(html.to_s).css('.shot-row img').map { |i| i['srcset'].to_s[/\S+/] || i['src'] }
    end

    # "photo" fills its frame, "plate" is shown whole (posters, pages, figures). `cover:` in the front matter decides
    # where the guess is wrong.
    def cover_kind(path, given = nil)
      return given if given
      w, h = ImageSize.of(path)
      path.to_s.end_with?('.png') || (w && w < h * 0.95) ? 'plate' : 'photo'
    end

    def image_size(path)
      ImageSize.of(path)
    end

    # what the text says about the picture at the top of its page, which it does not show a second time
    def picture_alt(html, path, title = nil)
      name = path.to_s.delete_prefix('/')
      img = Nokogiri::HTML5.fragment(html.to_s).css('img').find { |i| i['src'].to_s.delete_prefix('/') == name && !i['alt'].to_s.strip.empty? }
      img ? img['alt'].strip : title.to_s.sub(' | ', ' ')
    end

    # the words of a text without its marks: <br> parts two words, everything else is taken away
    def plain_words(html)
      Nokogiri::HTML5.fragment(html.to_s.gsub(/<br\s*\/?>/i, ' ')).text.gsub(/\s+/, ' ').strip
    end

    # ---------------------------------------------------------------------------------------------
    class ArticleMaker
      # copies: _data/pictures.yaml, the smaller versions made by _tools/pictures.py
      def initialize(doc, title, image, copies)
        @doc = doc
        @copies = copies
        @title = plain(title)
        @image = image.delete_prefix('/')
      end

      def run
        unwrap_blank(@doc)
        headings
        @doc.css('img').each { |img| picture(img) }
        videos
        figures
        cover_again unless @image.empty?
        gather_rows
        tables
        rules
        hash_lines
        labels
        two_voices(@doc)
        twin_sections
      end

      private

      def plain(text) = text.gsub(/[\s｜|]+/, '')

      def element(name, css)
        Nokogiri::XML::Node.new(name, @doc.document).tap { |n| n['class'] = css }
      end

      def unwrap_blank(node)
        node.children.each { |c| c.remove if c.text? && c.text.strip.empty? }
      end

      # The page has its own h1. Levels in use become h2, h3 ... without gaps; the class rank-N counts the
      # levels that are shown, so two articles look alike whichever level their author began with.
      def headings
        all = @doc.css('h1, h2, h3, h4, h5, h6')
        levels = all.map { |h| h.name[1].to_i }.uniq.sort
        all.each do |h|
          h['class'] = 'is-title' if plain(h.text) == @title   # says the title once more
        end
        shown = all.reject { |h| h['class'] }.map { |h| h.name[1].to_i }.uniq.sort
        all.each do |h|
          level = h.name[1].to_i
          rank = shown.index(level)
          h.name = "h#{[levels.index(level) + 2, 6].min}"
          h['class'] = "rank-#{rank + 1}" unless h['class']
          two_part_heading(h)
        end
      end

      def two_part_heading(h)
        return if h.element_children.any? { |c| !%w[strong em b].include?(c.name) }
        text = h.text.strip
        left, mark, right = text.partition(/\s*[｜|]\s*/)
        left, mark, right = text.partition(%r{ / }) if right.empty?
        if right.empty? || !(left =~ HAN || right =~ HAN)
          h['lang'] = text =~ HAN ? 'zh-Hant' : 'en'
          return
        end
        h['class'] = [h['class'], 'duo'].compact.join(' ')
        h.children.remove
        # a side in which both languages occur is the Chinese one
        zh_first = left =~ HAN && (right !~ HAN || left.scan(HAN).size > right.scan(HAN).size)
        [[left, zh_first], [mark, nil], [right, !zh_first]].each do |part, zh|
          span = element('span', zh.nil? ? 'sr' : nil)
          span.delete('class') unless zh.nil?
          span['lang'] = zh ? 'zh-Hant' : 'en' unless zh.nil?
          span.content = part
          h.add_child(span)
        end
      end

      def picture(img)
        @wanted ||= {}
        @wanted[img] = img['style'].to_s[/(\d+)px/, 1]&.to_i || (img['style'].to_s[/(?<!max-)width:\s*([\d.]+)%/, 1]&.to_f&.then { |w| w * 9.2 })
        %w[style align].each { |a| img.delete(a) }
        w, h = ImageSize.of(img['src'])
        if w
          img['width'] = w.to_s
          img['height'] = h.to_s
          img['style'] = "--r:#{(w.to_f / h).round(3)}"
        elsif img['src'].to_s.start_with?('/')
          img['data-missing'] = ''
        end
        img['loading'] = 'lazy'
        img['decoding'] = 'async'
        img['alt'] ||= ''
      end

      def videos
        @doc.css('div').each do |div|
          next unless div.at_css('> iframe')
          div.delete('style')
          div['class'] = 'video'
          div.css('iframe').each { |f| f.delete('style'); f['loading'] = 'lazy' }
        end
      end

      # ---- pictures
      def only_pictures?(node)
        node.at_css('img') && node.text.strip.empty? && node.css('*').all? { |c| %w[img a br].include?(c.name) }
      end

      def caption?(node)
        node&.name == 'p' && node['align'] == 'center' && !node.at_css('img')
      end

      def figures
        @doc.css('p, div').each do |node|
          next unless node.parent && only_pictures?(node) && node.ancestors.none? { |a| a.element? && a['data-part'] }
          pictures = node.css('img').map { |i| i.parent.name == 'a' ? i.parent : i }
          if pictures.size > 3
            node.name = 'div'
            node.attributes.each_key { |a| node.delete(a) }
            node['class'] = 'logos'
            node.css('br').each(&:remove)
            unwrap_blank(node)
            next
          end
          figure = element('figure', 'shot')
          figure.add_child(row(pictures))
          node.replace(figure)
        end
        # figures written by hand: <figure><img><figcaption>
        @doc.css('figure:not(.shot):not([data-part])').each do |figure|
          figure['class'] = 'shot'
          pictures = figure.css('> img')
          figure.prepend_child(row(pictures.to_a)) if pictures.any?
        end
        @doc.css('figure.shot').each do |figure|
          line = figure.next_element
          next if figure.at_css('figcaption') || !caption?(line)
          figure.add_child(caption(line))
        end
      end

      # The picture at the top of the page is not shown a second time, unless a caption belongs to it, it stands
      # in a row with others, or it is a figure that the text explains.
      def cover_again
        @doc.css('figure.shot').each do |figure|
          images = figure.css('img')
          next unless images.size == 1 && images[0]['src'].delete_prefix('/') == @image && !figure.at_css('figcaption')
          figure.remove unless @image.end_with?('.png')
        end
      end

      def row(pictures)
        element('div', 'shot-row').tap { |r| pictures.each { |p| r.add_child(p) } }
      end

      def caption(line)
        line.remove
        box = line.element_children.size == 1 && line.children.size == 1 && line.element_children[0].name == 'em' ? line.element_children[0] : line
        cap = element('figcaption', nil).tap { |c| c.delete('class') }
        lines(box).each { |nodes, lang| cap.add_child(span(nodes, lang)) }
        cap
      end

      def span(nodes, lang)
        s = element('span', nil)
        s.delete('class')
        s['lang'] = lang if lang
        nodes.each { |n| s.add_child(n) }
        s
      end

      # what stands between <br>s, with its language
      def lines(node)
        node.children.to_a.slice_when { |a, _| a.name == 'br' }.map do |part|
          part = part.reject { |n| n.name == 'br' }
          [part, language(part.map(&:text).join)]
        end.reject { |part, _| part.empty? }
      end

      # Figures that follow each other belong together: one figure with several rows. The caption of the
      # last one speaks for all of them.
      def gather_rows
        run = []
        @doc.children.to_a.push(nil).each do |node|
          if node&.element? && node['class'] == 'shot' && node.at_css('.shot-row')
            run << node
            next unless node.at_css('figcaption')
          end
          merge(run) if run.size > 1
          run = []
        end
        @doc.css('.shot').each { |f| shape(f) }
        @doc.css('.shot-row').each { |r| small_copies(r) }
      end

      def merge(run)
        target = run.last
        rows = []
        singles = []
        flush = lambda do
          n = singles.size
          first = [1, 3, 4].include?(n) || n == 5 ? 1 : 0        # one large picture, then the others
          first = 0 if n > 1 && ratio(singles[0]) < 1
          rows << row(singles.shift(first)) if first == 1
          rows << row(singles.shift(singles.size == 4 ? 2 : [singles.size, 3].min)) while singles.any?
        end
        run.each do |figure|
          figure.css('.shot-row').each do |r|
            pictures = r.element_children.to_a
            if pictures.size == 1 then singles << pictures[0]
            else
              flush.call
              rows << r
            end
          end
        end
        flush.call
        target.css('.shot-row').each(&:unlink)
        rows.reverse_each { |r| target.prepend_child(r) }
        run[0...-1].each(&:remove)
      end

      def small_copies(row)
        images = row.css('img')
        return if images.empty?
        width = row.parent['class'].to_s.include?('--side') ? 540 : 920 / images.size
        images.each do |img|
          next unless (sizes = @copies.dig(img['src'], 'sizes'))
          base = img['src'].sub('/images/', '/assets/img/w/').sub(/\.\w+\z/, '')
          next if sizes.empty?
          full = @copies[img['src']]['w']   # the picture itself serves large screens, unless a full copy saves much
          img['srcset'] = (sizes.map { |w| "#{base}-#{w}.webp #{w}w" } + (sizes.last == full ? [] : ["#{img['src']} #{full}w"])).join(', ')
          img['sizes'] = "(min-width: 900px) #{width}px, #{92 / images.size}vw"
        end
      end

      def ratio(node)
        img = node.name == 'img' ? node : node.at_css('img')
        img['height'] ? img['width'].to_f / img['height'].to_f : 1.5
      end

      # An upright or a small picture leaves room for its caption beside it.
      def shape(figure)
        images = figure.css('img')
        name_pictures(images, figure.at_css('figcaption'))
        images.each { |img| missing(img) if img['data-missing'] }
        figure['class'] = 'shot shot--plate' if images.any? && images.all? { |i| i['src'].to_s =~ /\.(png|svg)$/i }
        return unless images.size == 1
        img = images[0]
        wanted = @wanted[img] || 9999
        small = ratio(img) < 1.02 || wanted < 721 || (img['width'] && img['width'].to_i < 700)
        figure['class'] += ' shot--side' if small && !img['data-missing']
      end

      # a picture without a description of its own is called by the first sentence of its caption
      def name_pictures(images, caption)
        return unless caption
        words = (caption.at_css('> [lang]') || caption).text.gsub(/\s+/, ' ').strip
        words = words[/\A.{12,}?[.。](?=\s|\z|\p{Han})/] || words
        words = "#{words[0, 140].sub(/\s\S*\z/, '')} …" if words.size > 150
        images.each_with_index { |img, i| img['alt'] = images.size > 1 ? "#{words} (#{i + 1})" : words if img['alt'].strip.empty? }
      end

      # the file is not in images/: an empty frame keeps its place, and its caption, until it is added
      def missing(img)
        frame = element('div', 'shot-missing')
        frame.inner_html = '<span lang="zh-Hant">圖檔尚未提供</span> <span lang="en">Picture not yet available</span>'
        img.replace(frame)
      end

      def tables
        @doc.css('table').each do |table|
          next if table.ancestors.any? { |a| a.name == 'table' }
          box = element('div', 'table-scroll')
          box['tabindex'] = '0'
          box['role'] = 'region'
          box['aria-label'] = '表格 Table'
          heads = table.css('th')
          table.css('th, td').each { |cell| cell['lang'] ||= language(cell.text) || 'zh-Hant' if cell.text =~ HAN && cell.element_children.none? { |c| c['lang'] } }
          table['class'] = 'programme' if heads.size > 3 && heads[0].text =~ /time|時間/i      # stands as blocks on a phone
          table.replace(box)
          box.add_child(table)
        end
      end

      # The headings already part the text; a line before one is one line too many.
      def rules
        @doc.css('hr').each do |hr|
          after = hr.next_element
          before = hr.previous_element
          hr.remove if after.nil? || before.nil? || after.name =~ /^h\d$/ || after['class'].to_s =~ /shot|logos/ || after.name == 'hr' || hashes?(after) || before['class'].to_s =~ /shot/
        end
      end

      def hashes?(node) = node.name == 'p' && node.text.strip.match?(/\A(#[\p{L}\p{N}_]+\s*){2,}\z/)

      def hash_lines
        @doc.css('p').each { |p| p['class'] = 'hash' if hashes?(p) }
      end

      # Lines that each begin with a bold label, "**作者 Authors**：...", stay on lines of their own, also
      # when their author did not end them with two spaces.
      def labels
        @doc.css('p').each do |p|
          next unless p.children[0]&.name == 'strong'
          p.css('> strong').drop(1).each do |label|
            before = label.previous_sibling
            next unless before&.text? && before.text.end_with?("\n") && before.previous_sibling&.name != 'br' && label.text.match?(/\p{Han}.*[A-Za-z]/)
            label.add_previous_sibling(Nokogiri::XML::Node.new('br', @doc.document))
          end
        end
      end

      # ---- languages
      # zh-Hant, en, or nil for a text in both (or in neither): "日期 Date：..."
      def language(text)
        han = text.scan(HAN).size
        latin = text.scan(/[A-Za-z]/).size
        return if han + latin < 2
        return 'en' if han.zero?
        return if text.match?(/\p{Han}[^｜]*｜[^｜]*[A-Za-z]{2}/)            # "中文｜English" in one line
        stops = text.match?(/[，。；！？]/)
        return 'en' if !stops && han * 9 < latin
        sentence = text.scan(/[\x20-\x7e’‘“”–—éè]+/).map { |s| s.split.size }.max.to_i   # longest stretch of Latin words
        return 'zh-Hant' if stops && sentence < 18
        return 'zh-Hant' if !stops && sentence < 4 && han * 2 > latin
        nil
      end

      def language_of(node)
        return unless TEXT_TAGS.include?(node.name) && !node['class'] && !node.at_css('img')
        return if node.name == 'p' && split_lines(node)
        language(node.text)
      end

      # a paragraph "中文。<br>English." becomes two
      def split_lines(node)
        return unless node.at_css('> br')
        parts = lines(node)
        return unless parts.map(&:last).compact.uniq.size == 2 && parts.none? { |_, l| l.nil? }
        parts.chunk_while { |a, b| a[1] == b[1] }.to_a.size == 2
      end

      def two_voices(box)
        unwrap_blank(box)
        box.children.to_a.each do |node|
          next unless node.element? && node.name == 'p' && split_lines(node)
          lines(node).chunk_while { |a, b| a[1] == b[1] }.each do |same|
            p = Nokogiri::XML::Node.new('p', @doc.document)
            same.each_with_index { |(nodes, _), i| p.add_child(Nokogiri::XML::Node.new('br', @doc.document)) if i.positive?; nodes.each { |n| p.add_child(n) } }
            node.add_previous_sibling(p)
          end
          node.remove
        end
        runs = box.children.to_a.chunk_while { |a, b| (l = language_of(a)) && l == language_of(b) }.to_a
        runs.each { |run| (l = language_of(run[0])) && run.each { |n| n['lang'] = l } }
        voices = runs.select { |run| language_of(run[0]) }
        pairs = runs.each_cons(2).select { |a, b| language_of(a[0]) == 'zh-Hant' && language_of(b[0]) == 'en' }
        # English first and Chinese second only where that is all there is
        pairs = [voices] if pairs.empty? && voices.size == 2 && runs.index(voices[1]) == runs.index(voices[0]) + 1
        pairs.each do |a, b|
          b = b.first(a.size)                                       # what follows in English alone stays outside
          a = a.drop(1) if a.size > b.size && a[0].text.size < 40    # a short line above both texts
          a.map(&:name) == b.map(&:name) ? a.zip(b) { |x, y| twin([x], [y]) } : twin(a, b)
        end
      end

      def twin(a, b)
        box = element('div', 'twin')
        a[0].add_previous_sibling(box)
        [a, b].each do |nodes|
          side = Nokogiri::XML::Node.new('div', @doc.document)
          side['lang'] = nodes[0]['lang']
          nodes.each { |n| n.delete('lang'); side.add_child(n) }
          box.add_child(side)
        end
        # a link that only one side has must not disappear with that side
        links = box.element_children.map { |side| side.css('a').map { |l| l['href'] }.uniq.sort }
        box['data-keep'] = '' if links[0] != links[1]
      end

      # A section in Chinese followed by the same section in English, each with its own heading (courses)
      def twin_sections
        @doc.css('h2[lang="zh-Hant"], h3[lang="zh-Hant"]').each do |h|
          zh = section(h)
          en_heading = zh.last.next_element
          next unless en_heading&.name == h.name && en_heading['lang'] == 'en'
          en = section(en_heading)
          next unless zh.size > 1 && en.size > 1 && zh.drop(1).all? { |n| n['lang'] == 'zh-Hant' } && en.drop(1).all? { |n| n['lang'] == 'en' }
          box = element('div', 'twin twin--sections')
          h.add_previous_sibling(box)
          [zh, en].each do |nodes|
            side = Nokogiri::XML::Node.new('div', @doc.document)
            side['lang'] = nodes[0]['lang']
            nodes.each { |n| side.add_child(n) }
            box.add_child(side)
          end
        end
      end

      def section(heading)
        nodes = [heading]
        while (n = nodes.last.next_element) && n.name !~ /^h\d$/ do nodes << n end
        nodes
      end
    end

    # -------- width and height, read from the first bytes of a PNG, JPEG, GIF or WebP
    module ImageSize
      @known = {}

      def self.of(path)
        path = Addressable::URI.unencode(path.to_s.sub(/\?.*/, '').delete_prefix('/'))
        return if path.empty? || path.include?('://')
        @known.fetch(path) { @known[path] = File.file?(path) ? read(path) : nil }
      end

      def self.read(path)
        File.open(path, 'rb') do |f|
          head = f.read(32).to_s
          if head.start_with?("\x89PNG".b) then head[16, 8].unpack('N2')
          elsif head.start_with?('GIF') then head[6, 4].unpack('v2')
          elsif head[8, 4] == 'WEBP' then webp(head)
          elsif head.start_with?("\xFF\xD8".b) then jpeg(f)
          end
        end
      end

      def self.webp(head)
        case head[12, 4]
        when 'VP8 ' then head[26, 4].unpack('v2').map { |n| n & 0x3fff }
        when 'VP8L' then (n = head[21, 4].unpack1('V')) && [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]
        when 'VP8X' then [head[24, 3], head[27, 3]].map { |b| (b + "\0".b).unpack1('V') + 1 }
        end
      end

      def self.jpeg(file)
        file.seek(2)
        loop do
          marker = file.read(2) or return
          kind = marker.getbyte(1)
          size = file.read(2)&.unpack1('n') or return
          if (0xC0..0xCF).cover?(kind) && ![0xC4, 0xC8, 0xCC].include?(kind)
            height, width = file.read(5).unpack('xn2')
            return [width, height]
          end
          file.seek(size - 2, IO::SEEK_CUR)
        end
      end
    end
  end
end

Liquid::Template.register_filter(Jekyll::ArticleFilters)
