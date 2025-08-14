import xlwt

tittle_style = xlwt.easyxf('font: height 240, name Arial Medium, colour_index white, bold on; align: wrap on, vert centre, horiz center;' 'pattern: pattern solid, fore_colour violet')
tittle_style_new = xlwt.easyxf('font: height 200, name Arial Medium, colour_index white, bold on; align: wrap on, vert centre, horiz left;' 'pattern: pattern solid, fore_colour violet')
tittle_style_grey = xlwt.easyxf('font: height 200, name Arial Medium, colour_index black, bold on; align: wrap on, vert centre, horiz center;' 'pattern: pattern solid, fore_colour gray25')

subTitle_style = xlwt.easyxf('font: height 200, name Arial Medium, colour_index white, bold on, italic on; align: wrap on, vert centre, horiz left;' 'pattern: pattern solid, fore_colour violet')
subTitle_style_vertical = xlwt.easyxf('font: height 190, name Arial Medium, colour_index white, bold on, italic on; align: rotation 90, vert bottom, horiz left;' 'pattern: pattern solid, fore_colour violet')

subTitle_style_center = xlwt.easyxf('font: height 200, name Arial Medium, colour_index white, bold on, italic on; align: wrap on, vert centre, horiz centre;' 'pattern: pattern solid, fore_colour violet')

g_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz left;' 'pattern: pattern solid, fore_colour ice_blue')

gn_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour ice_blue')

gtn_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour ice_blue')
gtn_style_1 = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz centre;' 'pattern: pattern solid, fore_colour ice_blue')
gm_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour ice_blue')

style1_even = xlwt.easyxf('font: bold off,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz left;')
style1_odd = xlwt.easyxf('font: bold off,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz left;')

style2_even = xlwt.easyxf('font: bold off,height 200;' 'align: wrap on, vert centre, horiz right;')
style2_odd = xlwt.easyxf('font: bold off,height 200;' 'align: wrap on, vert centre, horiz right;')

style3_even = xlwt.easyxf('font: bold off,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz right;')
style3_odd = xlwt.easyxf('font: bold off,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz right;')

style3_bold_even = xlwt.easyxf('font: bold on,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz right;')
style3_bold_odd = xlwt.easyxf('font: bold on,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz right;')


style4_even = xlwt.easyxf('font: bold off,height 200;' 'align: wrap on, vert centre, horiz right;')
style4_odd = xlwt.easyxf('font: bold off,height 200;' 'align: wrap on, vert centre, horiz right;')

style5_even = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style5_odd = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;')


style6_even = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style6_odd = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;')

style7_even = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style7_odd = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;')

style8_even = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style8_odd = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz right;')

style9_even = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz left;' 'pattern: pattern solid, fore_colour 0x1A')
style9_odd = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz left;')

style10_even = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style10_odd = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz right;')

style11_even = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style11_odd = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color red;' 'align: wrap on, vert centre, horiz right;')

style13_even = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color blue;' 'align: wrap on, vert centre, horiz left;' 'pattern: pattern solid, fore_colour 0x1A')
style13_odd = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color blue;' 'align: wrap on, vert centre, horiz left;')

style14_even = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color blue;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style14_odd = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color blue;' 'align: wrap on, vert centre, horiz right;')

style15_even = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color blue;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')
style15_odd = xlwt.easyxf('font: bold off,name Arial Regular,height 200,color blue;' 'align: wrap on, vert centre, horiz right;')

style16 = xlwt.easyxf('font: bold off,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1F')

style17 = xlwt.easyxf('font: bold off,height 200,color red;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1F')

style18 = xlwt.easyxf('font: bold off,height 200,color blue;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1F')

style19_even = xlwt.easyxf('font: bold off,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz centre;')
style19_odd = xlwt.easyxf('font: bold off,name Arial Thin,height 200;' 'align: wrap on, vert centre, horiz centre;')

style20_even=xlwt.easyxf('font: height 180, name Arial Medium, colour_index black; align: wrap on, vert center, horiz right;borders:bottom thin,top thin,left thin, right thin;' 'pattern: pattern solid, fore_colour ivory')
style20_odd=xlwt.easyxf('font: height 180, name Arial Medium, colour_index black; align: wrap on, vert center, horiz right;borders:bottom thin,top thin,left thin, right thin;')

g_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')

g1_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour 0x1A')

g_style_center = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz centre;' 'pattern: pattern solid, fore_colour 0x1A')

gn_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour ice_blue')

gtn_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour ice_blue')

gm_style = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz right;' 'pattern: pattern solid, fore_colour ice_blue')

header_style_dict={ 'border': 1, 'bg_color': '#800080','bold': True,'text_wrap': True,'valign': 'vcenter',
                    'indent': 0,'font_color': '#ffffff','font_name':'Arial'}
title_style_dict={ 'border': 1, 'bg_color': '#800080', 'bold': True, 'text_wrap': True, 'valign': 'vcenter',
                      'indent':5, 'font_size': 13,'font_color': '#ffffff','font_name':'Arial'}
sheet_row_format_1_style_dict ={ 'border': 1, 'bg_color': '#FFFFFF', 'bold': False, 'text_wrap': True, 
                            'valign': 'vleft', 'indent': 0, 'font_size': 9, 'font_color': '#000000','font_name':'Arial'}
title_format_left_style_dict ={ 'border': 1, 'bg_color': '#800080','bold': True,'italic':True, 'text_wrap': True, 'valign': 'vleft',
                             'indent': 0, 'font_size': 11, 'font_color': '#ffffff','font_name':'Arial'}
title_format_right_style_dict ={ 'border': 1, 'bg_color': '#800080','bold': False, 'text_wrap': True, 'valign': 'vright',
                             'indent': 0, 'font_size': 11, 'font_color': '#ffffff','font_name':'Arial'}

sheet_row_format_float_style_dict ={ 'border': 1, 'bg_color': '#FFFFFF', 'bold': False, 'text_wrap': True, 
                            'valign': 'vleft', 'indent': 0, 'font_size': 9, 'font_color': '#000000','font_name':'Arial','num_format': '0.00'}

sheet_row_white_style_dict ={ 'border': 0, 'bg_color': '#FFFFFF', 'bold': False, 'text_wrap': True, 
                            'valign': 'vleft', 'indent': 0, 'font_size': 9, 'font_color': '#FFFFFF','font_name':'Arial'}

header_style_green_dict={ 'border': 1, 'bg_color': '#339966','bold': True,'text_wrap': True,'valign': 'vcenter',
                    'indent': 0,'font_color': '#000000','font_name':'Arial','font_size': 10}
header_style_ash_dict={ 'border': 1, 'bg_color': '#C0C0C0','bold': True,'text_wrap': True,'valign': 'vcenter','align':'center',
                    'indent': 0,'font_color': '#000000','font_name':'Arial'}
header_style_orange_dict={ 'border': 1, 'bg_color': '#FFCC99','bold': True,'text_wrap': True,'valign': 'vcenter','align':'center',
                    'indent': 0,'font_color': '#000000','font_name':'Arial'}

sheet_row_format_1_style_dict_bold ={ 'border': 1, 'bg_color': '#FFFFFF', 'bold': True, 'text_wrap': True, 
                            'valign': 'vleft', 'indent': 0, 'font_size': 9, 'font_color': '#000000','font_name':'Arial'}

sheet_row_format_1_style_dict_ash_bold ={ 'border': 1, 'bg_color': '#CCCCFF', 'bold': True, 'text_wrap': True, 'align':'right',
                            'valign': 'vleft', 'indent': 0, 'font_size': 9, 'font_color': '#000000','font_name':'Arial'}

header_style_dict_center={ 'border': 1, 'bg_color': '#800080','bold': True,'text_wrap': True,'valign': 'vcenter','align':'center',
                    'indent': 0,'font_color': '#ffffff','font_name':'Arial'}

style_content_bold = xlwt.easyxf('font: bold on,name Arial Regular,height 200;' 'align: wrap on, vert centre, horiz left;' 'pattern: pattern solid, fore_colour ice_blue')




borders = xlwt.Borders()
borders.left = xlwt.Borders.THIN
borders.right = xlwt.Borders.THIN
borders.top = xlwt.Borders.THIN
borders.bottom = xlwt.Borders.THIN

class ExcelStyles(object):
     
    def getBorders(self):
        bdr = xlwt.Borders()
        bdr.left = xlwt.Borders.THIN
        bdr.right = xlwt.Borders.THIN
        bdr.top = xlwt.Borders.THIN
        bdr.bottom = xlwt.Borders.THIN
        return  bdr 
       
    def title(self):
        tittle_style.borders = borders
        return  tittle_style
    
    def title_grey(self):
        tittle_style_grey.borders = borders
        return  tittle_style_grey
    
    def title_new(self):
        tittle_style.borders = borders
        return  tittle_style_new
    
    def subTitle(self):
        subTitle_style.borders = borders
        return  subTitle_style
    
    def subTitleVertical(self):
        subTitle_style_vertical.borders = borders
        return  subTitle_style_vertical
    
    
    def groupByTitle(self):
        g_style.borders = borders
        return  g_style
    
    def groupByTitle1(self):
        g1_style.num_format_str = '##########0.00'
        g1_style.borders = borders
        return  g1_style
    
    def contentTextBold(self, dataRowNo,fontColor='',backColor=''):
        style_content_bold.borders = borders
        return  style_content_bold
    
    def groupByTotal(self):
        gn_style.borders = borders
        gn_style.num_format_str = '########0.00'
        return  gn_style
    
    def contentTextBlue(self, dataRowNo,fontColor='',backColor=''):
        
        style13 = style13_odd
        style13.borders = borders
        return  style13
    
    def groupByTotalNumber(self):
        gtn_style.borders = borders
        gtn_style.num_format_str = '##########0'
        return  gtn_style
    
    def groupByTotalNumber1(self):
        gtn_style.borders = borders
        gtn_style.num_format_str = '##########0.00'
        return  gtn_style
    
    def groupByTotalMoney(self):
        gm_style.borders = borders
        gm_style.num_format_str = '##,##,##,##0.00'
        return  gm_style
    
    def subTitlecenter(self):
        subTitle_style_center.borders = borders
        return  subTitle_style_center
    
    def contentText(self, dataRowNo,fontColor='',backColor=''):
        style1 = None
        if dataRowNo % 2 == 0:
            style1 = style1_even
        else:
            style1 = style1_odd
        style1.borders = borders
        return  style1
   
    def contentMoney(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style2 = style2_even
        else:
             style2 = style2_odd
        style2.borders = borders
        style2.num_format_str = '##,##,##,##0.00'
        return  style2 
    
    def contentMoneyBold(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style5 = style5_even
        else:
             style5 = style5_odd
        style5.borders = borders
        style5.num_format_str = '##,##,##,##0.00'
        return  style5 
    
    
     
    def contentNumber(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style3 = style3_even
        else:
             style3 = style3_odd
        style3.borders = borders
        style3.num_format_str = '##########0'
        return  style3  
    
    
    def contentBoldNumber(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style3_bold = style3_bold_even
        else:
             style3_bold = style3_bold_odd
        style3_bold.borders = borders
        style3_bold.num_format_str = '##########0'
        return  style3_bold 

    
    def contentDecNum(self,dataRowNo):
        if dataRowNo % 2 == 0:
             style4 = style4_even
        else:
             style4 = style4_odd
        style4.borders = borders
        style4.num_format_str = '########0.00'
        return  style4
    
    def contentNumberBold(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style6 = style6_even
        else:
             style6 = style6_odd
        style6.borders = borders
        style6.num_format_str = '##########0'
        return  style6  
    
    def contentDecNumBold(self,dataRowNo):
        if dataRowNo % 2 == 0:
             style7 = style7_even
        else:
             style7 = style7_odd
        style7.borders = borders
        style7.num_format_str = '########0.00'
        return  style7
    
    def contentMoneyRed(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style8 = style8_even
        else:
             style8 = style8_odd
        style8.borders = borders
        style8.num_format_str = '##,##,##,##0.00'
        return  style8 

    def contentTextRed(self, dataRowNo,fontColor='',backColor=''):
        style9 = None
        if dataRowNo % 2 == 0:
            style9 = style9_even
        else:
            style9 = style9_odd
        style9.borders = borders
        return  style9

    def contentNumberRed(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style10 = style10_even
        else:
             style10 = style10_odd
        style10.borders = borders
        style10.num_format_str = '##########0'
        return  style10

    def contentDecNumRed(self,dataRowNo):
        if dataRowNo % 2 == 0:
             style11 = style11_even
        else:
             style11 = style11_odd
        style11.borders = borders
        style11.num_format_str = '########0.00'
        return  style11

    def contentNumberBlue(self, dataRowNo):
        
        style14 = style14_odd
        style14.borders = borders
        style14.num_format_str = '##########0'
        return  style14

    def contentDecNumBlue(self,dataRowNo):
        
        style15 = style15_odd
        style15.borders = borders
        style15.num_format_str = '########0.00'
        return  style15

    def contentDecNumExceed(self):
        style16.borders = borders
        style16.num_format_str = '########0.00'
        return  style16
    
    def contentDecNumExceedRed(self):
        style17.borders = borders
        style17.num_format_str = '########0.00'
        return  style17
    
    def contentDecNumExceedBlue(self):
        style18.borders = borders
        style18.num_format_str = '########0.00'
        return  style18

    def groupByTitlecenter(self):
        g_style_center.borders = borders
        return  g_style_center
    
    def contentNumbercenter(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style3 = style19_even
        else:
             style3 = style19_odd
        style3.borders = borders
        style3.num_format_str = '##########0'
        return  style3
    
    def groupByTitlecenter1(self):
        g_style_center.num_format_str = '##########0.00'
        g_style_center.borders = borders
        return  g_style_center
    
    def groupByTitlecenter2(self):
        g_style_center.num_format_str = '##########0'
        g_style_center.borders = borders
        return  g_style_center
    
    def contentNumbercenter1(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style3 = style19_even
        else:
             style3 = style19_odd
        style3.borders = borders
        style3.num_format_str = '##########0.0'
        return  style3
    
    def contentNumber1(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style3 = style3_even
        else:
             style3 = style3_odd
        style3.borders = borders
        style3.num_format_str = '##########0.0'
        return  style3
    
    def contentNumber2(self, dataRowNo):
        style3 = style20_even
        style3.borders = borders
        style3.num_format_str = '##########0.0'
        return  style3
    
    def contentNumber3(self, dataRowNo):
        style3 = style20_odd
        style3.borders = borders
        style3.num_format_str = '##########0.0'
        return  style3
    
    def groupByTotalNumberCenter(self):
        gtn_style_1.borders = borders
        gtn_style_1.num_format_str = '##########0'
        return  gtn_style_1
    
    def groupByTotalNumberCenter1(self):
        gtn_style_1.borders = borders
        gtn_style_1.num_format_str = '##########0.0'
        return  gtn_style_1
    
    def contentNumber_per(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style3 = style3_even
        else:
             style3 = style3_odd
        style3.borders = borders
        style3.num_format_str = '##########0.0%'
        return  style3
    
    def contentNumber_cur(self, dataRowNo):
        if dataRowNo % 2 == 0:
             style3 = style3_even
        else:
             style3 = style3_odd
        style3.borders = borders
        style3.num_format_str = '$##########0.0'
        return  style3
    
