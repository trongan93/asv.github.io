# A page that asks search engines to stay away (robots: noindex) is not offered to them in the sitemap either.
Jekyll::Hooks.register :site, :post_read do |site|
  (site.pages + site.documents).each { |page| page.data['sitemap'] = false if page.data['robots'].to_s.include?('noindex') }
end
